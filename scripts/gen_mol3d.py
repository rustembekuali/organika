"""3D шар-өзек модельдері мен реакция анимациясына арналған деректер.
Молекула: RDKit ETKDG + MMFF94, ең төмен энергиялы конформер, негізгі осі көлденең.
Реакция: реагент атомы → өнім атомы сәйкестігі. Ауыр атомдарда gen_scenes.py-дағы сәйкестік қолданылады
(2D анимациямен бірдей болуы үшін), сутектер ауыр атомдарын қуып жүреді, қалғаны элемент бойынша толықтырылады.
Пайдалану: python3 scripts/gen_mol3d.py scripts/_dump.json src/data/generated/mol3d.json"""
import json, sys
import numpy as np
from rdkit import Chem, RDLogger
from rdkit.Chem import AllChem
import gen_scenes as gs

RDLogger.DisableLog('rdApp.*')
MAX_MOL = 60     # бір молекуладағы атом саны
MAX_RX = 64      # реакцияның бір жағындағы атом саны
METALS = {'Na', 'K', 'Ca', 'Cu', 'Ag', 'Mg', 'Fe', 'Al'}

# SMILES-і жоқ қарапайым заттар: элементтер, координат (Å), байланыс [i, j, рет]; рет 0 — иондық (сызық салынбайды)
SIMPLE = {
    'h2': (['H', 'H'], [[-.37, 0, 0], [.37, 0, 0]], [[0, 1, 1]]),
    'co': (['C', 'O'], [[-.56, 0, 0], [.56, 0, 0]], [[0, 1, 3]]),
    'naoh': (['Na', 'O', 'H'], [[-1.3, 0, 0], [.75, 0, 0], [1.6, .4, 0]], [[0, 1, 0], [1, 2, 1]]),
    'koh': (['K', 'O', 'H'], [[-1.4, 0, 0], [.85, 0, 0], [1.7, .4, 0]], [[0, 1, 0], [1, 2, 1]]),
    'nacl': (['Na', 'Cl'], [[-1.2, 0, 0], [1.2, 0, 0]], [[0, 1, 0]]),
    'kcl': (['K', 'Cl'], [[-1.3, 0, 0], [1.3, 0, 0]], [[0, 1, 0]]),
    'kbr': (['K', 'Br'], [[-1.35, 0, 0], [1.35, 0, 0]], [[0, 1, 0]]),
    'cuo': (['Cu', 'O'], [[-.9, 0, 0], [.9, 0, 0]], [[0, 1, 0]]),
    'cao': (['Ca', 'O'], [[-1.1, 0, 0], [1.1, 0, 0]], [[0, 1, 0]]),
    'na2o': (['Na', 'O', 'Na'], [[-1.9, -.3, 0], [0, .3, 0], [1.9, -.3, 0]], [[0, 1, 0], [1, 2, 0]]),
    **{i: ([e], [[0, 0, 0]], []) for i, e in {'na': 'Na', 'k': 'K', 'ca': 'Ca', 'cu': 'Cu', 'ag': 'Ag', 'c': 'C'}.items()},
}
# Тек иллюстрацияға: база көмірсутек радикалын R деп қысқартқан немесе тізбегі шексіз заттардың толық үлгісі
EXTRA = {
    'x_stearic': 'CCCCCCCCCCCCCCCCCC(=O)O',
    'x_oleic': r'CCCCCCCC/C=C\CCCCCCCC(=O)O',
    'x_peptide': 'NCC(=O)N[C@@H](C)C(=O)NCC(=O)O',
    'x_maltose': 'OC[C@H]1O[C@H](O[C@H]2[C@H](O)[C@@H](O)[C@@H](O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@@H]1O',
    'x_pe': 'CCCCCCCCCC',
    'x_c16h34': 'CCCCCCCCCCCCCCCC',
}

def embed(smiles):
    m = Chem.MolFromSmiles(smiles)
    if m is None or any(a.GetAtomicNum() == 0 for a in m.GetAtoms()) or '.' in smiles: return None
    Chem.Kekulize(m, clearAromaticFlags=False)
    h = Chem.AddHs(m)
    if h.GetNumAtoms() > MAX_MOL: return None
    ids = list(AllChem.EmbedMultipleConfs(h, 40, randomSeed=7))
    if not ids: return None
    best = ids[0]
    if AllChem.MMFFHasAllMoleculeParams(h):
        res = AllChem.MMFFOptimizeMoleculeConfs(h, maxIters=1000)
        best = min(ids, key=lambda i: res[i][1])
    P = h.GetConformer(best).GetPositions()
    P = P - P.mean(0)
    if len(P) > 2:
        _, _, vt = np.linalg.svd(P, full_matrices=False)
        if np.linalg.det(vt) < 0: vt[2] *= -1     # айналық кескінге айналмауы тиіс
        P = P @ vt.T
    k = Chem.Mol(h); Chem.Kekulize(k, clearAromaticFlags=True)
    els = [a.GetSymbol() for a in h.GetAtoms()]
    bonds = []
    for b, kb in zip(h.GetBonds(), k.GetBonds()):
        i, j = b.GetBeginAtomIdx(), b.GetEndAtomIdx()
        o = int(kb.GetBondTypeAsDouble())
        if {els[i], els[j]} & METALS: o = 0
        bonds.append([i, j, o])
    return els, P.round(2).tolist(), bonds

def main(src, dst):
    data = json.load(open(src))
    subs = {s['id']: s for s in data['substances']}
    mols = {}
    for sid, s in subs.items():
        got = SIMPLE.get(sid) or (embed(s['smiles']) if s['smiles'] else None)
        if got: mols[sid] = got
    for sid, sm in EXTRA.items(): mols[sid] = embed(sm)
    rx, skipped = {}, []
    for r in data['reactions']:
        out = reaction(r, subs, mols)
        if out: rx[r['id']] = out
        else: skipped.append(r['id'])
    packed = {k: {'e': ' '.join(e), 'p': [round(v, 2) for q in p for v in q], 'b': [v for q in b for v in q]} for k, (e, p, b) in mols.items()}
    json.dump({'mols': packed, 'rx': rx}, open(dst, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('mols', len(mols), 'reactions', len(rx), 'skipped', len(skipped))

def reaction(r, subs, mols):
    sides = []
    for ts in (r['left'], r['right']):
        side = []
        for t in ts:
            if 'n' in (t['k'] or '') or t['id'] not in mols: return None
            side += [t['id']] * int(t['k'] or 1)
        sides.append(side)
    L, R = sides
    def atoms(side): return [(mi, ai) for mi, s in enumerate(side) for ai in range(len(mols[s][0]))]
    A, B = atoms(L), atoms(R)
    if len(A) != len(B) or len(A) > MAX_RX: return None
    el = lambda side, a: mols[side[a[0]]][0][a[1]]
    def nbrs(side):
        n = {a: [] for a in atoms(side)}
        for mi, s in enumerate(side):
            for i, j, _ in mols[s][2]: n[(mi, i)].append((mi, j)); n[(mi, j)].append((mi, i))
        return n
    nA, nB = nbrs(L), nbrs(R)
    m = {}   # өнім атомы → реагент атомы
    # 1) 2D сахнадағы ауыр атомдар сәйкестігі. Сахнада SMILES-і бар молекулалар ғана нөмірленеді
    gs.LAST = None
    try: gs.scene(r, subs)
    except Exception: pass
    if gs.LAST:
        iL = [i for i, s in enumerate(L) if subs[s]['smiles']]
        iR = [i for i, s in enumerate(R) if subs[s]['smiles']]
        for (pm, pa), (rm, ra) in gs.LAST.items():
            a, b = (iL[rm], ra), (iR[pm], pa)
            if el(L, a) == el(R, b): m[b] = a
    used = set(m.values())
    def take(b, a): m[b] = a; used.add(a)
    # 2) сутектер: ауыр атомында қалғандары
    def carry():
        for b, a in list(m.items()):
            hb = [x for x in nB[b] if el(R, x) == 'H' and x not in m]
            ha = [x for x in nA[a] if el(L, x) == 'H' and x not in used]
            for x, y in zip(hb, ha): take(x, y)
    carry()
    # 3) қалған ауыр атомдар, көп көршісі сәйкес келетінінен бастап
    while True:
        best = None
        for b in B:
            if b in m or el(R, b) == 'H': continue
            for a in A:
                if a in used or el(L, a) != el(R, b): continue
                s = sum(1 for x in nB[b] if m.get(x) in nA[a])
                if best is None or s > best[0]: best = (s, b, a)
        if not best: break
        take(best[1], best[2])
        carry()
    # 4) қалған сутектер: алдымен байланысып тұрған жұптар (H2), сосын кез келгені
    for b in B:
        if b in m: continue
        c = [a for a in A if a not in used and el(L, a) == el(R, b)]
        if not c: return None
        c.sort(key=lambda a: -sum(1 for x in nB[b] if m.get(x) in nA[a]))
        take(b, c[0])
    ia = {a: i for i, a in enumerate(A)}
    inv = {ia[a]: j for j, b in enumerate(B) for a in [m[b]]}
    return {'l': L, 'r': R, 'm': [inv[i] for i in range(len(A))]}

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
