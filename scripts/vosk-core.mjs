// Holt den Erkennungskern aus vosk-browser. Das Paket startet sonst einen Worker, der selbst lädt
// und `new Function` braucht. Beides verbietet die Content-Security-Policy, und so soll es bleiben.

function between(text, from, to) {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start);
  if (start < 0 || end < 0 || text.indexOf(from, start + 1) >= 0) throw new Error(`vosk-browser passt nicht mehr: ${from}`);
  return [start, end + to.length];
}
function replace(text, from, to, code) {
  const [start, end] = between(text, from, to);
  return text.slice(0, start) + code + text.slice(end);
}
function longestBase64(text) {
  // Ein regulärer Ausdruck über Megabytes sprengt den Stapel, deshalb von Hand gesucht.
  let best = '';
  for (const part of text.split(/['",]/)) if (part.length > best.length) best = part;
  if (best.length < 100000) throw new Error('vosk-browser passt nicht mehr: Kern nicht gefunden');
  return best;
}

/** Liefert den Kern als Skript und das WASM dazu. */
export function voskCore(bundle) {
  let code = Buffer.from(longestBase64(bundle), 'base64').toString('utf8');
  const wasm64 = longestBase64(code);
  code = code.replace(wasm64, () => '');
  const [, end] = between(code, 'var LoadVosk = voskWasm.exports;', '\n');
  const start = code.indexOf('var voskWasm = {exports: {}};');
  if (start < 0) throw new Error('vosk-browser passt nicht mehr: Anfang');
  code = code.slice(start, end);
  code = replace(code, 'return new Function("body",', ')(body)}', 'return {[name]:function(){return body.apply(this,arguments)}}[name]}');
  code = replace(code, 'var returns=argTypes[0].name!=="void";', 'return invokerFunction}', `
    var wiredTypes=argTypes.slice(isClassMethodFunc?1:2);
    return function(...args){
      if(args.length!==argCount-2)throwBindingError("function "+humanName+" called with "+args.length+" arguments");
      var destructors=needsDestructorStack?[]:null;
      var wired=(isClassMethodFunc?[this,...args]:args).map((value,i)=>wiredTypes[i].toWireType(destructors,value));
      var rv=cppInvokerFunc(cppTargetFunc,...wired);
      if(needsDestructorStack)runDestructors(destructors);
      else wiredTypes.forEach((type,i)=>{if(type.destructorFunction!==null)type.destructorFunction(wired[i]);});
      if(argTypes[0].name!=="void")return argTypes[0].fromWireType(rv);
    }}`);
  return { code, wasm: Buffer.from(wasm64, 'base64') };
}
