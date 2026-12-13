// SPDX-License-Identifier: GPL-3.0-or-later
import { LOG_LABEL, PLUGIN_VERSION } from './version';
import { tool, type Tool, type ToolsProviderController } from '@lmstudio/sdk';
import { globalConfigSchematics } from './config';
import { HttpError } from './localHttp';
import { readerErrorCode } from './localReader';
import { ReaderHost } from './localSettings';

const host = new ReaderHost();
export async function toolsProvider(ctl:ToolsProviderController):Promise<Tool[]> {
 const configure = async (signal: AbortSignal, status:(message:string)=>void) => {
  status('Review the local settings / Sprawdź ustawienia lokalne.');
  const result = await host.configureSession(signal);
  return 'Knowledge Capsule settings session: '+result+'. Review the result in your browser.';
 };
 const safe = async (run:()=>Promise<string>) => {
  if (process.platform !== 'win32') return 'Knowledge Capsule '+PLUGIN_VERSION+' targets Windows.';
  try { return await run(); }
  catch (error) {
   console.error(LOG_LABEL,error instanceof HttpError?error.code:readerErrorCode(error));
   return 'Could not open Knowledge Capsule. Check the local plugin log.';
  }
 };
 return [
  tool({name:'open_knowledge_capsule',description:'Open the local Knowledge Capsule reader on an explicit user request to open Knowledge Capsule or Kapsuła Wiedzy. Example: Otwórz Kapsułę Wiedzy. For ordinary questions, answer directly without calling this tool. Returns an opening status.',parameters:{},implementation:async(_,{signal,status})=>safe(async()=>{
   if (ctl.getGlobalPluginConfig(globalConfigSchematics).get('alwaysConfigureV7') || !await host.runApproved()) return configure(signal,status);
   return 'Knowledge Capsule reader opened in your browser.';
  })}),
  tool({name:'configure_knowledge_capsule',description:'Open Knowledge Capsule consent and folder settings only when the user explicitly requests those settings. Returns an opening status.',parameters:{},implementation:async(_,{signal,status})=>safe(()=>configure(signal,status))}),
 ];
}
