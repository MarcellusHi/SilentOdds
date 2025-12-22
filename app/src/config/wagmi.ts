import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'Silent Odds',
  projectId: '70f29b324f6c4a64b1a1d1af2b275eee',
  chains: [sepolia],
  ssr: false,
});
