// SPDX-License-Identifier: GPL-3.0-or-later
import { createConfigSchematics } from '@lmstudio/sdk';
// Keep the settings-first flag compatible with earlier installations.
export const globalConfigSchematics = createConfigSchematics()
  .field('alwaysConfigureV7','boolean',{displayName:'Open settings first / Najpierw otwórz ustawienia',hint:'ON: review or change local folders and consent before opening. Turn OFF after saving to resume direct opening. / Wł.: zmień foldery, tryb lub zgodę. Po zapisaniu wyłącz, aby otwierać bez konfiguracji.'},false)
  .build();
