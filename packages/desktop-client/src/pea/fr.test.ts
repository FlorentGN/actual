import { readFileSync } from 'node:fs';
import path from 'node:path';

import { createInstance } from 'i18next';
import type { BackendModule } from 'i18next';

import { peaFrenchTranslations, registerPeaFrenchTranslations } from './fr';

// The PEA strings live in these files; the dashboard menu entry is the only
// PEA string in Overview.tsx, so it is extracted by its PEA mention.
const peaSourceFiles = [
  '../components/reports/reports/PeaCard.tsx',
  '../components/reports/reports/peaDisplay.ts',
  '../components/reports/reports/peaQuotes.ts',
  '../components/settings/PeaSettings.tsx',
];

function extractKeys(source: string): string[] {
  const keys: string[] = [];
  for (const match of source.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/gs)) {
    keys.push(match[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\'));
  }
  for (const match of source.matchAll(/<Trans>([\s\S]*?)<\/Trans>/g)) {
    const text = match[1].replace(/\s+/g, ' ').trim();
    if (text) {
      keys.push(text);
    }
  }
  return keys;
}

function extractPeaKeys(): Set<string> {
  const keys = new Set<string>();
  for (const file of peaSourceFiles) {
    const source = readFileSync(
      path.resolve(import.meta.dirname, file),
      'utf8',
    );
    for (const key of extractKeys(source)) {
      keys.add(key);
    }
  }
  const overview = readFileSync(
    path.resolve(import.meta.dirname, '../components/reports/Overview.tsx'),
    'utf8',
  );
  for (const key of extractKeys(overview)) {
    if (key.includes('PEA')) {
      keys.add(key);
    }
  }
  return keys;
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1]).sort();
}

// Stands in for the official bundle downloaded at build time. The read
// resolves asynchronously, like the dynamic import of a locale chunk.
function fakeOfficialBackend(
  bundle: Record<string, string>,
  reads: string[],
): BackendModule {
  return {
    type: 'backend',
    init() {
      // Nothing to set up.
    },
    read(language, _namespace, callback) {
      reads.push(language);
      queueMicrotask(() => {
        callback(null, language === 'fr' ? bundle : {});
      });
    },
  };
}

describe('PEA French translations', () => {
  it('covers every PEA string used in the code, with no orphan key', () => {
    const usedKeys = extractPeaKeys();
    expect([...usedKeys].sort()).toEqual(
      Object.keys(peaFrenchTranslations).sort(),
    );
  });

  it('preserves interpolation placeholders and uses straight quotes', () => {
    for (const [key, translation] of Object.entries(peaFrenchTranslations)) {
      expect(placeholders(translation)).toEqual(placeholders(key));
      expect(translation).not.toMatch(/[‘’“”]/);
      expect(translation.length).toBeGreaterThan(0);
    }
  });

  it('renders French in fr and the English key in en, with interpolation', async () => {
    const reads: string[] = [];
    const instance = createInstance();
    await instance.use(fakeOfficialBackend({}, reads)).init({
      lng: 'en',
      fallbackLng: false,
      nsSeparator: false,
      keySeparator: false,
      interpolation: { escapeValue: false },
    });
    registerPeaFrenchTranslations(instance);

    expect(instance.t('Total invested')).toBe('Total invested');

    await instance.changeLanguage('fr');
    expect(instance.t('Total invested')).toBe('Montant total placé');
    expect(instance.t('PEA tracking')).toBe('Suivi du PEA');
    expect(
      instance.t(
        'Quantity {{quantity}} · Average cost {{averageCost}} · {{quote}}',
        {
          quantity: '10',
          averageCost: '100.00',
          quote: 'Cours 110.00 (Yahoo Finance)',
        },
      ),
    ).toBe('Quantité 10 · PRU 100.00 · Cours 110.00 (Yahoo Finance)');

    await instance.changeLanguage('en');
    expect(instance.t('Total invested')).toBe('Total invested');
  });

  it('loads the official French bundle, then overlays the PEA strings', async () => {
    const reads: string[] = [];
    const instance = createInstance();
    // Same sequence as i18n.ts: init in English without awaiting it,
    // register the overlay right away, switch to French once the user
    // preference is applied. The initial English load must not register
    // the fr bundle, or i18next skips the official one.
    const initialized = instance
      .use(
        fakeOfficialBackend(
          { Budget: 'Budget officiel', Save: 'Wording officiel' },
          reads,
        ),
      )
      .init({
        lng: 'en',
        fallbackLng: false,
        nsSeparator: false,
        keySeparator: false,
        interpolation: { escapeValue: false },
      });
    registerPeaFrenchTranslations(instance);
    await initialized;
    expect(reads).toEqual(['en']);
    expect(instance.hasResourceBundle('fr', 'translation')).toBe(false);

    await instance.changeLanguage('fr');

    // The overlay must not short-circuit the official bundle load.
    expect(reads).toContain('fr');
    expect(instance.t('Budget')).toBe('Budget officiel');
    // PEA keys come from the overlay, over the official wording.
    expect(instance.t('Save')).toBe('Enregistrer');
    expect(instance.t('PEA tracking')).toBe('Suivi du PEA');
  });
});
