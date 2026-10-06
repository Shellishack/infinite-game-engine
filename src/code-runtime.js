import {parse} from 'acorn';
import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex} from '@noble/hashes/utils.js';

export const CODE_API = 1;
export const codeHash = value => bytesToHex(sha256(new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value))));
const forbidden = new Set(['__proto__','prototype','constructor','caller','callee','arguments']);
const nodes = new Set(['Program','ExportNamedDeclaration','FunctionDeclaration','BlockStatement','VariableDeclaration','VariableDeclarator','Identifier','Literal','ReturnStatement','IfStatement','ExpressionStatement','BinaryExpression','LogicalExpression','UnaryExpression','ConditionalExpression','MemberExpression','CallExpression','ObjectExpression','Property','ArrayExpression','AssignmentExpression','UpdateExpression','ForOfStatement','WhileStatement','BreakStatement','EmptyStatement']);
const math = {abs:Math.abs,min:Math.min,max:Math.max,floor:Math.floor,ceil:Math.ceil,round:Math.round,sqrt:Math.sqrt};
const hooks = new Set(['init','act','tick','migrate','run']);
const cache = new Map();
function check(condition,message){if(!condition)throw new Error(message);}
function property(key){check((typeof key==='string'||Number.isInteger(key))&&!forbidden.has(String(key)),'Forbidden property');return key;}
export function compileCode(source,{kind='behavior'}={}) {
  check(typeof source==='string'&&source.length>0&&source.length<=16000,'Code must be 1–16000 characters');
  const tree=parse(source,{ecmaVersion:2022,sourceType:'module'});let count=0;
  function walk(node,depth=0){if(!node||typeof node!=='object')return;check(depth<64&&++count<=3000,'Code structure exceeds budget');check(nodes.has(node.type),`Unsupported code syntax: ${node.type}`);
    if(node.type==='Identifier')check(!forbidden.has(node.name),'Forbidden identifier');
    if(node.type==='Literal')check(!node.regex&&!node.bigint&&(!(typeof node.value==='number')||Number.isFinite(node.value)),'Unsupported literal');
    if(node.type==='FunctionDeclaration')check(hooks.has(node.id?.name)&&!node.async&&!node.generator&&node.params.every(p=>p.type==='Identifier'),'Invalid API function');
    if(node.type==='AssignmentExpression'||node.type==='UpdateExpression')check((node.left||node.argument).type==='Identifier','Snapshots and SDK objects are read-only');
    if(node.type==='MemberExpression'&&!node.computed)property(node.property.name);
    if(node.type==='CallExpression'){check(node.callee.type==='MemberExpression'&&node.callee.object.type==='Identifier'&&['sdk','Math'].includes(node.callee.object.name)&&!node.callee.computed&&!node.optional,'Calls are limited to sdk and deterministic Math');const name=node.callee.property.name;check(node.callee.object.name==='Math'?Object.hasOwn(math,name):(kind==='behavior'?['intent']:['require','get','set','energy','spend','give','event']).includes(name),'Unknown code API method');}
    if(node.type==='Property')check(node.kind==='init'&&!node.method&&!node.computed,'Only plain object properties are supported');
    for(const [key,value]of Object.entries(node)){if(['start','end','type','raw','value','name','operator','kind'].includes(key))continue;if(Array.isArray(value)){for(const child of value)if(child?.type)walk(child,depth+1);}else if(value?.type)walk(value,depth+1);}
  }
  walk(tree);const exports={};
  for(const node of tree.body){check(node.type==='ExportNamedDeclaration'&&node.declaration?.type==='FunctionDeclaration','Only exported API functions are allowed at module level');const f=node.declaration;check(!exports[f.id.name],'Duplicate API function');check(f.params.length===2&&f.params[1].name==='sdk','Use (ctx, sdk) parameters');exports[f.id.name]=f;}
  for(const fn of Object.values(exports)){
    const allowed=new Set([...fn.params.map(p=>p.name),'Math']);
    function scan(n,parent,key,validate){if(!n?.type)return;if(n.type==='FunctionDeclaration')check(n===fn,'Nested functions are unsupported');if(n.type==='VariableDeclarator')check(n.id.type==='Identifier'&&!['sdk','Math'].includes(n.id.name),'Invalid local declaration');if(!validate&&n.type==='VariableDeclarator')allowed.add(n.id.name);
      if(validate&&n.type==='Identifier'&&!(parent?.type==='MemberExpression'&&key==='property'&&!parent.computed)&&!(parent?.type==='Property'&&key==='key')&&!(parent?.type==='FunctionDeclaration'&&key==='id'))check(allowed.has(n.name),`Unknown code variable: ${n.name}`);
      for(const [k,v]of Object.entries(n)){if(Array.isArray(v)){for(const child of v)scan(child,n,k,validate);}else if(v?.type)scan(v,n,k,validate);}}
    scan(fn,null,'',false);scan(fn,null,'',true);
  }
  check(kind==='behavior'?Object.keys(exports).length===1&&!!exports.run:!exports.run&&Object.keys(exports).length>0,'Wrong code artifact hooks');
  const artifact={format:'infinite-games-code',version:1,apiVersion:CODE_API,kind,source,hash:codeHash(`${kind}:${source}`)};
  cache.set(artifact.hash,exports);if(cache.size>128)cache.delete(cache.keys().next().value);return artifact;
}
function safeData(value){let nodes=0,size=0;const path=new Set();function visit(v,depth){check(depth<32&&++nodes<=12000,'Data structure exceeds budget');if(v&&typeof v==='object'){check(!path.has(v),'Cyclic data is forbidden');path.add(v);const entries=Object.entries(v);check(entries.length<=512,'Collection exceeds budget');for(const [key,item]of entries){property(key);size+=key.length;visit(item,depth+1);}path.delete(v);}else{check(['string','number','boolean','undefined'].includes(typeof v)||v===null,'Only JSON data is allowed');check(typeof v!=='number'||Number.isFinite(v),'Non-finite data');size+=typeof v==='string'?v.length:8;}check(size<=128000,'Snapshot/output exceeds budget');}visit(value,0);const clone=structuredClone(value);function freeze(v){if(v&&typeof v==='object'){for(const item of Object.values(v))freeze(item);Object.freeze(v);}}freeze(clone);return clone;}

// This is an interpreter, not eval/vm/Function or a worker executing ambient JS.
// Code can only read copied JSON, change local variables, and call an injected SDK.
export function executeCode(artifact,hook,context,sdk,{steps=10000,signal}={}) {
  check(artifact?.format==='infinite-games-code'&&artifact.version===1&&artifact.apiVersion===CODE_API&&artifact.hash===codeHash(`${artifact.kind}:${artifact.source}`),'Code artifact integrity/API mismatch');
  if(!cache.has(artifact.hash))compileCode(artifact.source,{kind:artifact.kind});
  const fn=cache.get(artifact.hash)[hook];if(!fn)return undefined;
  const locals=new Map([[fn.params[0].name,safeData(context)]]);let remaining=steps,calls=0;
  const consume=()=>{check(!signal?.aborted,'Code execution cancelled');check(--remaining>=0,'Code instruction budget exceeded');};
  function get(obj,key){key=property(key);check(obj!==null&&obj!==undefined,'Cannot read missing value');if((Array.isArray(obj)||typeof obj==='string')&&key==='length')return obj.length;check(typeof obj==='object'&&Object.hasOwn(obj,key),'Property is not available');return obj[key];}
  function expr(n){consume();switch(n.type){
    case 'Literal':return n.value;
    case 'Identifier':check(locals.has(n.name),`Unknown variable: ${n.name}`);return locals.get(n.name);
    case 'ArrayExpression':check(n.elements.length<=128,'Array too large');return n.elements.map(e=>expr(e));
    case 'ObjectExpression':{const o=Object.create(null);for(const p of n.properties)o[property(p.key.name??p.key.value)]=expr(p.value);return o;}
    case 'MemberExpression':return get(expr(n.object),n.computed?expr(n.property):n.property.name);
    case 'UnaryExpression':{const v=expr(n.argument);if(n.operator==='!')return !v;if(n.operator==='-')return -v;if(n.operator==='+')return +v;throw Error('Unsupported unary operator');}
    case 'LogicalExpression':{const a=expr(n.left);return n.operator==='&&'?(a&&expr(n.right)):n.operator==='||'?(a||expr(n.right)):n.operator==='??'?(a??expr(n.right)):undefined;}
    case 'ConditionalExpression':return expr(n.test)?expr(n.consequent):expr(n.alternate);
    case 'BinaryExpression':{const a=expr(n.left),b=expr(n.right);switch(n.operator){case '+':{const result=a+b;check(typeof result!=='string'||result.length<=4000,'String too large');return result;}case '-':return a-b;case '*':return a*b;case '/':return a/b;case '%':return a%b;case '===':return a===b;case '!==':return a!==b;case '<':return a<b;case '<=':return a<=b;case '>':return a>b;case '>=':return a>=b;default:throw Error('Unsupported binary operator');}}
    case 'AssignmentExpression':{check(locals.has(n.left.name),'Assignment to missing local');const b=expr(n.right),a=locals.get(n.left.name);const v=n.operator==='='?b:n.operator==='+='?a+b:n.operator==='-='?a-b:undefined;check(v!==undefined,'Unsupported assignment');check(typeof v!=='string'||v.length<=4000,'String too large');locals.set(n.left.name,v);return v;}
    case 'UpdateExpression':{check(locals.has(n.argument.name),'Update to missing local');const old=locals.get(n.argument.name),v=old+(n.operator==='++'?1:-1);locals.set(n.argument.name,v);return n.prefix?v:old;}
    case 'CallExpression':{check(++calls<=64,'SDK call budget exceeded');const name=property(n.callee.property.name),args=n.arguments.map(a=>safeData(expr(a)));const api=n.callee.object.name==='Math'?math:sdk;check(Object.hasOwn(api,name)&&typeof api[name]==='function','SDK method is not available');const result=api[name](...args);return result===undefined?undefined:safeData(result);}
    default:throw Error(`Unsupported expression: ${n.type}`);
  }}
  function statement(n){consume();switch(n.type){
    case 'BlockStatement':for(const s of n.body){const control=statement(s);if(control)return control;}break;
    case 'VariableDeclaration':for(const d of n.declarations){check(d.id.type==='Identifier'&&!['sdk','Math'].includes(d.id.name),'Invalid local');locals.set(d.id.name,d.init?expr(d.init):undefined);}break;
    case 'ExpressionStatement':expr(n.expression);break;
    case 'ReturnStatement':return {return:true,value:n.argument?expr(n.argument):undefined};
    case 'IfStatement':return expr(n.test)?statement(n.consequent):n.alternate?statement(n.alternate):undefined;
    case 'WhileStatement':while(expr(n.test)){const c=statement(n.body);if(c?.return)return c;if(c?.break)break;}break;
    case 'ForOfStatement':{check(n.left.type==='VariableDeclaration'&&n.left.declarations.length===1&&n.left.declarations[0].id.type==='Identifier','Invalid loop');const values=expr(n.right);check(Array.isArray(values)&&values.length<=512,'Loop needs bounded array');for(const v of values){locals.set(n.left.declarations[0].id.name,v);const c=statement(n.body);if(c?.return)return c;if(c?.break)break;}break;}
    case 'BreakStatement':return {break:true};
    case 'EmptyStatement':break;
    default:throw Error(`Unsupported statement: ${n.type}`);
  }}
  const result=statement(fn.body)?.value;return result===undefined?undefined:safeData(result);
}
