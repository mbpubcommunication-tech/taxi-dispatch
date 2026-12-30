// Mini-moteur qui applique les règles Realtime Database (lecture / écriture / validation)
// pour tester la sécurité hors ligne. Couvre le sous-ensemble utilisé par database.rules.json.
const SV = (v) => v && typeof v === 'object' && v['.sv'] === 'timestamp';

export function clean(v) {
  if (SV(v)) return Date.now();
  if (v === undefined || v === null) return null;
  if (typeof v !== 'object') return v;
  const o = {};
  for (const [k, x] of Object.entries(v)) {
    const c = clean(x);
    if (c !== null) o[k] = c;
  }
  return Object.keys(o).length ? o : null;
}
const split = (p) => p.split('/').filter(Boolean);
export function getAt(tree, path) {
  let cur = tree;
  for (const k of split(path)) {
    if (cur == null || typeof cur !== 'object') return null;
    cur = cur[k];
  }
  return cur === undefined ? null : cur;
}
export function setAt(tree, path, value) {
  const keys = split(path);
  if (!keys.length) return clean(value) || {};
  const root = structuredClone(tree || {});
  let cur = root;
  keys.slice(0, -1).forEach((k) => {
    if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k];
  });
  cur[keys.at(-1)] = clean(value);
  return clean(root) || {};
}
class Snap {
  constructor(tree, path) { this.tree = tree; this.path = split(path).join('/'); }
  val() { return getAt(this.tree, this.path); }
  exists() { return this.val() !== null; }
  child(p) { return new Snap(this.tree, `${this.path}/${p}`); }
  parent() { return new Snap(this.tree, split(this.path).slice(0, -1).join('/')); }
  hasChildren(list) { const v = this.val(); if (!v || typeof v !== 'object') return false; return !list || list.every((k) => v[k] != null); }
  hasChild(k) { return this.child(k).exists(); }
  isString() { return typeof this.val() === 'string'; }
  isNumber() { return typeof this.val() === 'number'; }
  isBoolean() { return typeof this.val() === 'boolean'; }
}
function evalExpr(expr, ctx) {
  if (expr === true || expr === false) return expr;
  const names = Object.keys(ctx);
  try {
    // eslint-disable-next-line no-new-func
    return !!new Function(...names, `return (${expr});`)(...names.map((n) => ctx[n]));
  } catch {
    return false; // une règle en erreur refuse, comme Firebase
  }
}
function walk(rules, path) {
  const out = [{ node: rules, vars: {}, path: '' }];
  let node = rules, vars = {}, p = '';
  for (const k of split(path)) {
    if (!node) { out.push({ node: undefined, vars, path: `${p}/${k}` }); p = `${p}/${k}`; continue; }
    let next = node[k];
    if (next === undefined) {
      const w = Object.keys(node).find((x) => x.startsWith('$'));
      if (w) { next = node[w]; vars = { ...vars, [w]: k }; }
    }
    node = next; p = `${p}/${k}`;
    out.push({ node, vars, path: p });
  }
  return out;
}
const ctxFor = (oldRoot, newRoot, path, vars, auth) => ({ auth, root: new Snap(oldRoot, ''), data: new Snap(oldRoot, path), newData: new Snap(newRoot, path), now: Date.now(), ...vars });

export function canRead(rules, tree, path, auth) {
  return walk(rules.rules, path).some(({ node, vars, path: p }) => node && node['.read'] !== undefined && evalExpr(node['.read'], ctxFor(tree, tree, p, vars, auth)));
}
function canWrite(rules, oldRoot, newRoot, path, auth) {
  return walk(rules.rules, path).some(({ node, vars, path: p }) => node && node['.write'] !== undefined && evalExpr(node['.write'], ctxFor(oldRoot, newRoot, p, vars, auth)));
}
function validateTree(rulesNode, oldRoot, newRoot, path, vars, auth) {
  const nv = getAt(newRoot, path);
  if (nv === null || !rulesNode) return;
  if (rulesNode['.validate'] !== undefined && !evalExpr(rulesNode['.validate'], ctxFor(oldRoot, newRoot, path, vars, auth))) throw new Error(`validate@${path}`);
  if (nv && typeof nv === 'object') {
    for (const k of Object.keys(nv)) {
      let child = rulesNode[k], v2 = vars;
      if (child === undefined) {
        const w = Object.keys(rulesNode).find((x) => x.startsWith('$'));
        if (w) { child = rulesNode[w]; v2 = { ...vars, [w]: k }; }
      }
      if (child !== undefined) validateTree(child, oldRoot, newRoot, `${path}/${k}`, v2, auth);
    }
  }
}
/** updates : { chemin: valeur } (multi-chemins). Renvoie le nouvel arbre ou lève PERMISSION_DENIED. */
export function applyWrite(rules, tree, updates, auth) {
  let next = tree;
  for (const [p, v] of Object.entries(updates)) next = setAt(next, p, v);
  for (const p of Object.keys(updates)) {
    if (!canWrite(rules, tree, next, p, auth)) throw Object.assign(new Error(`PERMISSION_DENIED: write ${p}`), { code: 'PERMISSION_DENIED' });
    const chain = walk(rules.rules, p);
    try {
      chain.slice(0, -1).forEach(({ node, vars, path: ap }) => {
        if (node && node['.validate'] !== undefined && getAt(next, ap) !== null && !evalExpr(node['.validate'], ctxFor(tree, next, ap, vars, auth))) throw new Error(`validate@${ap}`);
      });
      const last = chain.at(-1);
      validateTree(last.node, tree, next, p, last.vars, auth);
    } catch (e) {
      throw Object.assign(new Error(`PERMISSION_DENIED: ${e.message}`), { code: 'PERMISSION_DENIED' });
    }
  }
  return next;
}
