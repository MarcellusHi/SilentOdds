import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-container">
        <div className="brand">
          <div className="brand-mark">SO</div>
          <div>
            <p className="brand-title">Silent Odds</p>
            <p className="brand-subtitle">Encrypted dice on Sepolia</p>
          </div>
        </div>
        <ConnectButton />
      </div>
    </header>
  );
}
