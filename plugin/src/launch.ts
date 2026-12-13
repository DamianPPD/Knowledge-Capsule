// SPDX-License-Identifier: GPL-3.0-or-later
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { win32 } from 'node:path';
const run=promisify(execFile);
const ps=()=>win32.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
export async function openLocal(file:string){await run(ps(),['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference = 'Stop'; Start-Process -FilePath $env:KC_READER_PATH"],{env:{...process.env,KC_READER_PATH:file},windowsHide:true,timeout:15000});}
export async function pickFolder(){
 const {stdout}=await run(ps(),['-NoProfile','-STA','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Knowledge Capsule - select folder / wybierz folder'; $d.ShowNewFolderButton=$true; try { if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { [Console]::WriteLine($d.SelectedPath) } } finally { $d.Dispose() }"],{windowsHide:true,timeout:120000,encoding:'utf8'});
 return stdout.trim();
}

// Pass only a verified file as data. The fixed script never interprets the path as a command.
const selectOriginal = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class CapsuleExplorer {
 [DllImport("shell32.dll", CharSet=CharSet.Unicode, ExactSpelling=true)]
 static extern int SHParseDisplayName(string name, IntPtr bind, out IntPtr item, uint mask, out uint attributes);
 [DllImport("shell32.dll", ExactSpelling=true)]
 static extern int SHOpenFolderAndSelectItems(IntPtr item, uint count, IntPtr children, uint flags);
 public static void Reveal(string path) {
  IntPtr item;
  uint attributes;
  Marshal.ThrowExceptionForHR(SHParseDisplayName(path, IntPtr.Zero, out item, 0, out attributes));
  try { Marshal.ThrowExceptionForHR(SHOpenFolderAndSelectItems(item, 0, IntPtr.Zero, 0)); }
  finally { Marshal.FreeCoTaskMem(item); }
 }
}
'@
[CapsuleExplorer]::Reveal($env:KC_ORIGINAL_FILE)
`;
export async function revealOriginal(file: string) {
 if (process.platform !== 'win32' || !/^[a-z]:\\.*\.conversation\.json$/i.test(file)) throw new Error('FILE_LOCATION_UNAVAILABLE');
 await run(ps(), ['-NoProfile','-NonInteractive','-STA','-Command',selectOriginal],
  {env:{...process.env,KC_ORIGINAL_FILE:file},windowsHide:true,timeout:15000});
}
