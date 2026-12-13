// SPDX-License-Identifier: GPL-3.0-or-later
import type { PluginContext } from '@lmstudio/sdk';
import { globalConfigSchematics } from './config';
import { toolsProvider } from './toolsProvider';
export async function main(context: PluginContext) {
  context.withGlobalConfigSchematics(globalConfigSchematics);
  context.withToolsProvider(toolsProvider);
}
