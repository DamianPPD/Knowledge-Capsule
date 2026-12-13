// SPDX-License-Identifier: GPL-3.0-or-later
type Data = Record<string, unknown>;
type Language = 'pl' | 'en';
type Message = {role: string; text: string; reasoning: string; model: string};
const asData = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? value as Data : {};
const string = (value: unknown) => typeof value === 'string' ? value : '';
const roles: Record<Language, Record<string, string>> = {
 pl: {user:'Użytkownik',human:'Użytkownik',assistant:'AI',ai:'AI',model:'AI',system:'System',tool:'Narzędzie',function:'Narzędzie'},
 en: {user:'User',human:'User',assistant:'AI',ai:'AI',model:'AI',system:'System',tool:'Tool',function:'Tool'},
};
function role(message: Data) {
 return string(message.role ?? message.sender ?? asData(message.author).role ?? message.author ?? asData(message.message).role).toLowerCase();
}
function selected(value: unknown): Data {
 const message = asData(value);
 if (!Array.isArray(message.versions) || !message.versions.length) return message;
 const index = typeof message.currentlySelected === 'number' ? message.currentlySelected : 0;
 return asData(message.versions[index] ?? message.versions[0]);
}
function extract(value: unknown, language: Language, depth = 0): string {
 if (depth > 14 || value == null) return '';
 if (typeof value === 'string') return value;
 if (Array.isArray(value)) return value.map(part => extract(part,language,depth+1)).filter(Boolean).join('\n');
 const entry = asData(value);
 const type = string(entry.type);
 if (/image|audio|attachment|file/i.test(type)) return language === 'pl' ? '[Załącznik]' : '[Attachment]';
 if (/tool.call/i.test(type)) return language === 'pl' ? '[Wywołanie narzędzia]' : '[Tool call]';
 for (const key of ['text','content','parts','value','message','output','answer','response']) {
  const part = extract(entry[key],language,depth+1);
  if (part) return part;
 }
 return '';
}
function series(value: unknown, depth = 0): Data[][] {
 if (!value || typeof value !== 'object' || depth > 14) return [];
 if (Array.isArray(value)) {
  const direct = value.map(selected).filter(message => Object.prototype.hasOwnProperty.call(roles.en, role(message)));
  return direct.length ? [direct] : value.flatMap(part => series(part,depth+1));
 }
 const entry = asData(value);
 const known = ['messages','conversation','chat','history','turns','data','nodes','children','branches','root','conversationTree','messageTree','message','entries'];
 const nested = known.flatMap(name => series(entry[name],depth+1));
 if (nested.length) return nested;
 if (Object.prototype.hasOwnProperty.call(roles.en,role(entry))) return [[entry]];
 return Object.keys(entry).filter(name => !['content','metadata','attachments',...known].includes(name))
   .flatMap(name => series(entry[name],depth+1));
}
function messageFrom(message: Data, language: Language): Message {
 let text = extract(message.content ?? message.parts ?? message.text ?? message.message,language);
 let reasoning = extract(message.reasoning ?? message.reasoningContent ?? message.thinking,language);
 if (Array.isArray(message.steps)) {
  const answers: string[] = [];
  const thoughts: string[] = [];
  for (const value of message.steps) {
   const step = asData(value);
   if (step.type !== 'contentBlock') continue;
   const content = Array.isArray(step.content) ? step.content.filter(part => /^(text)$|image|audio|file|attachment/i.test(string(asData(part).type))) : step.content;
   const body = extract(content,language);
   if (body) (asData(step.style).type === 'thinking' ? thoughts : answers).push(body);
  }
  if (answers.length) text = answers.join('\n\n');
  if (thoughts.length) reasoning = thoughts.join('\n\n');
 }
 return {role:role(message),text,reasoning,model:string(message.model ?? asData(message.senderInfo).senderName)};
}
function escapeHeading(text: string) { return text.replace(/[\\`*_\[\]<>#]/g, '\\$&').replace(/[\r\n]+/g,' '); }
function fenced(value: string, format = '') {
 let size = 3;
 for (const match of value.matchAll(/`+/g)) size = Math.max(size, match[0].length + 1);
 const delimiter = '`'.repeat(size);
 return delimiter+format+'\n'+value+'\n'+delimiter;
}
export function formatConversation(document: object, title: string, note: string, language: Language, md: boolean) {
 const pl = language === 'pl';
 const data = asData(document);
 const direct = Array.isArray(data.messages) ? data.messages.map(selected).filter(item => Object.prototype.hasOwnProperty.call(roles.en,role(item))) : [];
 const alternatives = direct.length ? [] : series(document).sort((a,b) => b.length-a.length);
 const messages = (direct.length ? direct : alternatives[0]?.length > 1 ? alternatives[0] : alternatives.flat())
   .map(item => messageFrom(item,language));
 const name = title || (pl ? 'Rozmowa bez tytułu' : 'Untitled conversation');
 const noteLabel = pl ? 'Notatka' : 'Note';
 const reasonLabel = pl ? 'Rozumowanie' : 'Reasoning';
 const heading = md ? '# '+escapeHeading(name) : name;
 const annotation = note ? (md ? '## '+noteLabel+'\n\n'+fenced(note) : noteLabel+'\n'+note) : '';
 const body = messages.length ? messages.map(item => {
  const label = roles[language][item.role] + (item.model ? ' · '+item.model : '');
  if (md) return '## '+escapeHeading(label)+'\n\n'+(item.reasoning ? '### '+reasonLabel+'\n\n'+fenced(item.reasoning)+'\n\n' : '')+item.text;
  return label+'\n'+(item.reasoning ? '['+reasonLabel+']\n'+item.reasoning+'\n' : '')+item.text;
 }).join(md ? '\n\n---\n\n' : '\n\n--------------------\n\n')
  : md ? fenced(JSON.stringify(document,null,2),'json') : JSON.stringify(document,null,2);
 return [heading,annotation,body].filter(Boolean).join('\n\n')+'\n';
}
