// SPDX-License-Identifier: GPL-3.0-or-later
import { LOG_LABEL, PLUGIN_VERSION } from './version';
import { tool, type Tool, type ToolsProviderController } from '@lmstudio/sdk';
import { globalConfigSchematics } from './config';
import { HttpError } from './localHttp';
import { readerErrorCode } from './localReader';
import { ReaderHost } from './localSettings';

const host = new ReaderHost(undefined,true);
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
   return (error as NodeJS.ErrnoException)?.code==='EADDRINUSE' ? 'PORT_BUSY · Zakończ poprzednią sesję zarządzania. End the previous management session.' : 'Could not open Knowledge Capsule. Check the local plugin log.';
  }
 };
 return [
  tool({name:'open_knowledge_capsule',description:'Open the local Knowledge Capsule reader on an explicit user request to open Knowledge Capsule or Kapsuła Wiedzy. EVERY explicit request for a new tab or fresh data requires one NEW invocation, even if an earlier tab is open. Never reuse an earlier result or retry within one turn. Otwórz Kapsułę Wiedzy. Otwórz ponownie. For ordinary questions, answer directly without calling this tool. Returns an opening status.',parameters:{},implementation:async(_,{signal,status})=>safe(async()=>{
   if (ctl.getGlobalPluginConfig(globalConfigSchematics).get('alwaysConfigureV7') || !await host.runApproved(signal)) return configure(signal,status);
   return 'Knowledge Capsule · '+host.lastResult+' · See browser for status. This session has ended. A later request always needs a new tool call.';
  })}),
  tool({name:'manage_knowledge_capsule',description:'Only when explicitly requested, open a temporary local archive management tab for backups, index or Explorer. The user must click to make a backup. End with Finish or after 10 minutes. No automatic retry.',parameters:{},implementation:async(_,{signal,status})=>safe(async()=>{
   if(!await host.runApproved(signal,true))return configure(signal,status);
   return 'Management session ended. See browser for results.';
  })}),
  tool({name:'configure_knowledge_capsule',description:'Open Knowledge Capsule consent and folder settings only when the user explicitly requests those settings. Returns an opening status.',parameters:{},implementation:async(_,{signal,status})=>safe(()=>configure(signal,status))}),
 ];
}
