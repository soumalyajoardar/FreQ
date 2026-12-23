import React, { useState } from 'react';
import { Sparkles, KeyRound, Trash2, Check } from 'lucide-react';
import { aiAssist } from '../services/aiAssist';

// Optional bring-your-own-key AI discovery assist settings card.
export const AiAssistCard: React.FC = () => {
  const [keyInput, setKeyInput] = useState<string>(() => aiAssist.getApiKey());
  const [enabled, setEnabled] = useState<boolean>(() => aiAssist.isEnabled());
  const [notice, setNotice] = useState<string>('');
  const validKey = keyInput.trim().length >= 10;

  const apply = (nextKey: string, nextEnabled: boolean) => {
    const cleaned = nextKey.trim();
    const on = nextEnabled && cleaned.length >= 10;
    aiAssist.setConfig({ apiKey: cleaned, enabled: on });
    setKeyInput(cleaned);
    setEnabled(on);
  };

  const handleSave = () => {
    const cleaned = keyInput.trim();
    if (cleaned.length < 10) {
      setNotice('Enter a valid Gemini API key first.');
      return;
    }
    apply(cleaned, true);
    setNotice('AI assist is on. The key is saved only on this device.');
  };

  const handleToggle = () => {
    if (enabled) {
      apply(keyInput, false);
      setNotice('AI assist is off.');
      return;
    }
    const cleaned = keyInput.trim();
    if (cleaned.length < 10) {
      setNotice('Enter a Gemini API key first.');
      return;
    }
    apply(cleaned, true);
    setNotice('AI assist is on.');
  };

  const handleClear = () => {
    apply('', false);
    setNotice('Key removed. AI assist is off.');
  };

  return (
    <section className="fq-set-section">
      <div className="fq-set-head">
        <span className="fq-set-icon"><Sparkles size={16} /></span>
        <div style={{ flex: 1 }}>
          <h2 className="fq-set-title">AI discovery assist (optional)</h2>
          <p className="fq-set-desc">
            Use your own free Google Gemini API key to add smarter similar-song searches to radio, autoplay and Discovery Mix.
            Off by default. The key stays on this device, and only the seed song title and artist are sent to Google.
            If the key is missing, the request fails or it times out, FreQ falls back to its on-device ranking.
          </p>
        </div>
      </div>

      <div className="fq-set-row" style={{ gap: '8px', flexWrap: 'wrap' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 220px', minWidth: 0 }}>
          <KeyRound size={14} color="var(--text-muted)" />
          <input
            type="password"
            value={keyInput}
            onChange={e => {
              setKeyInput(e.target.value);
              if (notice) setNotice('');
            }}
            placeholder="Gemini API key"
            autoComplete="off"
            spellCheck={false}
            aria-label="Gemini API key"
            style={{
              flex: 1,
              minWidth: 0,
              height: '34px',
              padding: '0 11px',
              borderRadius: '10px',
              border: '1px solid var(--line)',
              background: 'rgba(var(--ink-rgb), 0.04)',
              color: 'var(--text-primary)',
              fontSize: '12.5px',
              outline: 'none',
            }}
          />
        </span>
        <button className="fq-btn" onClick={handleSave} disabled={!validKey} style={{ opacity: validKey ? 1 : 0.5 }}>
          <Check size={13} /> Save
        </button>
        {(aiAssist.isConfigured() || keyInput.length > 0) && (
          <button className="fq-btn" onClick={handleClear} title="Remove saved key">
            <Trash2 size={13} /> Remove
          </button>
        )}
      </div>

      <button className="fq-set-row" onClick={handleToggle} style={{ textAlign: 'left' }} title="Opt in to Gemini query suggestions">
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
          <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Use AI suggestions</span>
          <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
            {enabled ? 'On: radio and mixes add Gemini similar-song searches' : 'Off: on-device ranking only'}
          </span>
        </span>
        <span className="fq-switch" style={{ background: enabled ? 'var(--accent-cyan)' : 'rgba(var(--ink-rgb), 0.14)' }}>
          <i style={{ left: enabled ? '19px' : '2px', background: enabled ? 'var(--accent-ink)' : '#fff' }} />
        </span>
      </button>

      {notice && (
        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{notice}</div>
      )}
    </section>
  );
};
