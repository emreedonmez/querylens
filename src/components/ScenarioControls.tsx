import { tr } from '../i18n';
import customerScenario from '../../examples/customer-workload.qlens.json';
import { useRef, useState } from 'react';
import type { DatabaseAsset, RunConfig } from '../types';
import {
  applyScenario,
  createScenario,
  MAX_SCENARIO_BYTES,
  parseScenario,
  saveScenario,
} from '../scenario';
import type { Scenario } from '../scenario';

export function ScenarioControls({
  config,
  asset,
  apply,
  disabled,
}: {
  config: RunConfig;
  asset: DatabaseAsset | null;
  apply: (config: RunConfig) => void;
  disabled: boolean;
}) {
  const file = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ scenario: Scenario; mode: 'load' | 'save' } | null>(
    () =>
      new URLSearchParams(window.location.search).get('example') === 'customer-workload'
        ? { scenario: parseScenario(JSON.stringify(customerScenario)), mode: 'load' }
        : null,
  );
  const [error, setError] = useState('');
  const version = useRef(0);
  function dismissPreview() {
    version.current++;
    setPreview(null);
    setError('');
    const url = new URL(window.location.href);
    if (url.searchParams.get('example') === 'customer-workload') {
      url.searchParams.delete('example');
      window.history.replaceState(window.history.state, '', url);
    }
  }
  return (
    <div className="scenario-controls">
      <div className="scenario-actions">
        <input
          ref={file}
          className="sr-only"
          type="file"
          accept=".json"
          aria-label={tr('Scenario file')}
          disabled={disabled}
          onChange={async (event) => {
            const selected = event.target.files?.[0];
            event.target.value = '';
            if (!selected) return;
            const token = ++version.current;
            setError('');
            setPreview(null);
            try {
              if (selected.size > MAX_SCENARIO_BYTES)
                throw new Error(tr('Scenario file limit: 300 KB.'));
              const scenario = parseScenario(await selected.text());
              if (token === version.current) setPreview({ scenario, mode: 'load' });
            } catch (cause) {
              if (token === version.current)
                setError(
                  cause instanceof Error ? cause.message : tr('The scenario could not be read.'),
                );
            }
          }}
        />
        <button disabled={disabled} onClick={() => file.current?.click()}>
          {tr('Load scenario')}{' '}
        </button>
        <button
          disabled={disabled}
          onClick={() => {
            version.current++;
            setError('');
            try {
              setPreview({ scenario: createScenario(config, asset), mode: 'save' });
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : tr('Check scenario settings.'));
            }
          }}
        >
          {tr('Save scenario')}{' '}
        </button>
      </div>
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {preview && (
        <section className="scenario-preview" aria-label={tr('Scenario preview')}>
          <div className="section-heading">
            <h2>{preview.mode === 'load' ? tr('Review scenario') : tr('Review export')}</h2>
            <button disabled={disabled} onClick={dismissPreview}>
              {tr('Close preview')}{' '}
            </button>
          </div>
          <p className="fine-print">
            {tr(
              'Includes SQL and parameter values, which may be private. No database bytes or query results are included. Applying settings never starts a run.',
            )}{' '}
          </p>
          <pre tabIndex={0}>{JSON.stringify(preview.scenario, null, 2)}</pre>
          <button
            className="primary-button"
            disabled={disabled}
            onClick={() => {
              try {
                if (preview.mode === 'save') saveScenario(preview.scenario);
                else apply(applyScenario(preview.scenario, asset));
                dismissPreview();
              } catch (cause) {
                setError(
                  cause instanceof Error ? cause.message : tr('Scenario source does not match.'),
                );
              }
            }}
          >
            {preview.mode === 'load' ? tr('Apply scenario') : tr('Download scenario')}
          </button>
        </section>
      )}
    </div>
  );
}
