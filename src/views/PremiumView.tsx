import React, { useState } from 'react';
import {
  Crown,
  Sparkles,
  Check,
  KeyRound,
  AudioLines,
  DownloadCloud,
  Palette,
  Radio,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import {
  formatRedemptionCode,
  getPremiumState,
  normalizeRedemptionCode,
  PremiumState,
  redeemAdminCode,
  revokePremium,
} from '../services/premiumStore';
import { applyTheme } from '../services/theme';
import { applyQualityPreset } from '../components/PlayerBar';
import { audioEngine } from '../services/audioEngine';
import { libraryStore } from '../services/libraryStore';

interface PremiumViewProps {
  onToast?: (msg: string, tone?: 'info' | 'success' | 'danger') => void;
}

const UPCOMING_PERKS = [
  { icon: AudioLines, title: 'Origin Master Studio DSP', desc: 'Studio mastering presets for clarity, soundstage & sub-bass punch.' },
  { icon: Palette, title: '24K Gold Edition', desc: 'Exclusive golden obsidian theme & FreQ Premium crown flair.' },
  { icon: Sparkles, title: 'Priority Dynamic Lyrics', desc: 'Pre-warmed word-level sync cache and priority lyric lookup.' },
  { icon: DownloadCloud, title: 'Priority Offline Vault', desc: 'Unlimited high-speed offline saves on-device.' },
  { icon: Radio, title: 'VIP Listen Together Host', desc: 'Priority party rooms with golden host badge.' },
];

export const PremiumView: React.FC<PremiumViewProps> = ({ onToast }) => {
  const [premium, setPremium] = useState<PremiumState>(() => getPremiumState());
  const [showAdminRedeem, setShowAdminRedeem] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [masterApplied, setMasterApplied] = useState(false);

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const res = await redeemAdminCode(codeInput);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPremium(res.state);
      setCodeInput('');
      setShowAdminRedeem(false);
      applyTheme('gold');
      onToast?.('FreQ Premium activated — 24K Gold Edition unlocked', 'success');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateMasterDsp = () => {
    applyQualityPreset('QHD');
    audioEngine.setBassBoost(0.55);
    libraryStore.setBassBoost(0.55);
    setMasterApplied(true);
    onToast?.('Origin Master DSP preset applied', 'success');
  };

  const handleApplyGoldTheme = () => {
    applyTheme('gold');
    onToast?.('Applied 24K Gold theme', 'success');
  };

  const cleanLen = normalizeRedemptionCode(codeInput).length;

  if (premium.active) {
    return (
      <div
        className="fq-view view-enter"
        style={{ display: 'flex', flexDirection: 'column', gap: '24px', paddingTop: '18px', maxWidth: '940px', width: '100%' }}
      >
        <header className="fq-page-head" style={{ paddingBottom: 0, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="fq-kicker" style={{ color: '#fbbf24' }}>Member Access</span>
              <span
                className="fq-chip"
                style={{
                  height: '22px',
                  fontSize: '9.5px',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: '#fde68a',
                  borderColor: 'rgba(245, 158, 11, 0.5)',
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.28), rgba(251, 191, 36, 0.12))',
                }}
              >
                <Crown size={11} color="#fbbf24" />
                ACTIVE
              </span>
            </div>

            <h1
              className="fq-h1"
              style={{
                background: 'linear-gradient(105deg, #fef08a 0%, #fbbf24 45%, #d97706 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                color: '#fbbf24',
                textShadow: '0 0 36px rgba(245, 158, 11, 0.28)',
              }}
            >
              FreQ Premium
            </h1>

            <p className="fq-muted" style={{ fontSize: '13px', maxWidth: '580px', lineHeight: 1.55 }}>
              Your admin-issued 24K Gold Edition membership is unlocked on this device.
            </p>
          </div>
        </header>

        <section
          className="fq-panel"
          style={{
            padding: '26px',
            borderRadius: '20px',
            border: '1px solid rgba(245, 158, 11, 0.42)',
            background:
              'radial-gradient(120% 130% at 0% 0%, rgba(251, 191, 36, 0.16), transparent 60%), linear-gradient(160deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.01))',
            boxShadow: 'inset 0 1px 0 rgba(254, 240, 138, 0.28), 0 20px 50px rgba(0, 0, 0, 0.45)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '20px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '52px',
                height: '52px',
                borderRadius: '15px',
                display: 'grid',
                placeItems: 'center',
                background: 'linear-gradient(145deg, rgba(251, 191, 36, 0.34), rgba(217, 119, 6, 0.14))',
                border: '1px solid rgba(251, 191, 36, 0.52)',
                boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.45), 0 8px 24px rgba(245, 158, 11, 0.28)',
              }}
            >
              <Crown size={24} color="#fde68a" />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div
                style={{
                  fontSize: '18px',
                  fontWeight: 800,
                  letterSpacing: '-0.02em',
                  background: 'linear-gradient(95deg, #fef08a 0%, #fbbf24 52%, #f59e0b 100%)',
                  WebkitBackgroundClip: 'text',
                  backgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                FreQ Premium
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                Verified license {premium.codeHint ? `(${premium.codeHint})` : ''}
                {premium.activatedAt ? ` · Activated ${new Date(premium.activatedAt).toLocaleDateString()}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            <button type="button" className="fq-btn fq-btn-primary" onClick={handleApplyGoldTheme}>
              <Palette size={14} />
              Apply 24K Gold Theme
            </button>
            <button type="button" className="fq-btn" onClick={handleActivateMasterDsp}>
              <AudioLines size={14} />
              {masterApplied ? 'Origin Master Active' : 'Apply Origin Master DSP'}
            </button>
            <button
              type="button"
              className="fq-btn fq-btn-ghost"
              onClick={() => {
                revokePremium();
                setPremium({ active: false });
                onToast?.('Premium license deactivated on this device', 'info');
              }}
              style={{ fontSize: '12px' }}
            >
              Deactivate
            </button>
          </div>
        </section>

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {UPCOMING_PERKS.map(perk => {
            const Icon = perk.icon;
            return (
              <div key={perk.title} className="fq-panel" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px', borderColor: 'rgba(245, 158, 11, 0.25)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span className="fq-set-icon" style={{ color: '#fbbf24', borderColor: 'rgba(245, 158, 11, 0.35)', background: 'rgba(245, 158, 11, 0.12)' }}>
                    <Icon size={16} />
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', fontWeight: 700, color: '#fbbf24' }}>
                    <Check size={13} />
                    Unlocked
                  </span>
                </div>
                <div style={{ fontSize: '14px', fontWeight: 680, color: 'var(--text-primary)' }}>{perk.title}</div>
                <p className="fq-muted" style={{ fontSize: '12px', lineHeight: 1.5, margin: 0 }}>{perk.desc}</p>
              </div>
            );
          })}
        </section>
      </div>
    );
  }

  return (
    <div
      className="fq-view view-enter"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '26px',
        paddingTop: '24px',
        maxWidth: '880px',
        width: '100%',
      }}
    >
      {/* Coming Soon Hero Card */}
      <section
        className="fq-panel"
        style={{
          position: 'relative',
          overflow: 'hidden',
          padding: '44px 36px',
          borderRadius: '24px',
          border: '1px solid rgba(251, 191, 36, 0.28)',
          background:
            'radial-gradient(95% 110% at 15% 0%, rgba(251, 191, 36, 0.16), transparent 58%), linear-gradient(165deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.012))',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 24px 60px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '14px',
              display: 'grid',
              placeItems: 'center',
              background: 'linear-gradient(145deg, rgba(251, 191, 36, 0.3), rgba(217, 119, 6, 0.12))',
              border: '1px solid rgba(251, 191, 36, 0.46)',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.42), 0 8px 20px rgba(245, 158, 11, 0.22)',
            }}
          >
            <Crown size={20} color="#fde68a" />
          </div>
          <span
            className="fq-chip"
            style={{
              height: '26px',
              fontSize: '10px',
              fontWeight: 800,
              letterSpacing: '0.12em',
              color: '#fde68a',
              borderColor: 'rgba(251, 191, 36, 0.42)',
              background: 'rgba(245, 158, 11, 0.14)',
            }}
          >
            <Clock size={12} color="#fbbf24" />
            COMING SOON
          </span>
        </div>

        <h1 className="fq-h1" style={{ margin: 0, lineHeight: 1.05 }}>
          <span
            style={{
              background: 'linear-gradient(105deg, #fef08a 0%, #fbbf24 50%, #d97706 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              color: '#fbbf24',
            }}
          >
            FreQ Premium
          </span>{' '}
          is coming soon.
        </h1>

        <p className="fq-muted" style={{ fontSize: '13.5px', maxWidth: '560px', lineHeight: 1.6, margin: 0 }}>
          We are putting the finishing touches on studio mastering presets, exclusive 24K Gold visuals, priority dynamic lyrics, and unlimited offline perks. Stay tuned.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
          {UPCOMING_PERKS.map(p => (
            <span key={p.title} className="fq-chip">
              <p.icon size={12} color="#fbbf24" />
              {p.title}
            </span>
          ))}
        </div>
      </section>

      {/* Subtle Admin Redemption Trigger */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div>
          <button
            type="button"
            className="fq-btn fq-btn-ghost"
            onClick={() => setShowAdminRedeem(v => !v)}
            style={{ fontSize: '12px', color: 'var(--text-muted)' }}
          >
            <KeyRound size={13} />
            {showAdminRedeem ? 'Hide admin code entry' : 'Have an admin redemption code?'}
          </button>
        </div>

        {showAdminRedeem && (
          <section
            className="fq-panel"
            style={{
              padding: '22px',
              borderRadius: '18px',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <form onSubmit={handleRedeem} style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
              <input
                type="text"
                value={codeInput}
                onChange={e => {
                  setError(null);
                  setCodeInput(formatRedemptionCode(e.target.value));
                }}
                placeholder="XXXX-XXXX-XXXX"
                spellCheck={false}
                autoComplete="off"
                maxLength={14}
                style={{
                  flex: '1 1 220px',
                  maxWidth: '300px',
                  height: '40px',
                  padding: '0 14px',
                  borderRadius: '12px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: `1px solid ${error ? 'rgba(244, 63, 94, 0.55)' : 'rgba(255, 255, 255, 0.16)'}`,
                  color: '#fff',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                }}
              />
              <button
                type="submit"
                className="fq-btn fq-btn-primary"
                disabled={busy || cleanLen !== 12}
                style={{
                  opacity: cleanLen === 12 && !busy ? 1 : 0.55,
                  cursor: cleanLen === 12 && !busy ? 'pointer' : 'not-allowed',
                }}
              >
                <Crown size={14} />
                {busy ? 'Verifying…' : 'Redeem Code'}
              </button>
              <span className="fq-kicker" style={{ fontSize: '10px', opacity: 0.7 }}>
                {cleanLen}/12 chars
              </span>
            </form>

            {error && (
              <div style={{ fontSize: '12px', color: '#fda4af', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldCheck size={14} />
                {error}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
