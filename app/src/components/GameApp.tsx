import { useMemo, useState } from 'react';
import { useAccount, useReadContract } from 'wagmi';
import { Contract, ZeroHash, parseEther } from 'ethers';
import { Header } from './Header';
import { CONTRACT_ABI, CONTRACT_ADDRESS, POINTS_PER_ETH, REWARD_POINTS } from '../config/contracts';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { useEthersSigner } from '../hooks/useEthersSigner';
import '../styles/GameApp.css';

type PlayerState = readonly [string, string, string, string];

type DecryptedState = {
  balance: string;
  dice?: string;
  guess?: string;
  reward?: string;
};

export function GameApp() {
  const { address, isConnected } = useAccount();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();
  const signerPromise = useEthersSigner();

  const [ethInput, setEthInput] = useState('0.1');
  const [guess, setGuess] = useState<1 | 2>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [decryptedState, setDecryptedState] = useState<DecryptedState | null>(null);

  const {
    data: rawPlayerState,
    refetch: refetchState,
    isLoading: isStateLoading
  } = useReadContract({
    address: CONTRACT_ADDRESS,
    abi: CONTRACT_ABI,
    functionName: 'getPlayerState',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  const playerState = rawPlayerState as PlayerState | undefined;

  const pointsPreview = useMemo(() => {
    const value = parseFloat(ethInput || '0');
    if (Number.isNaN(value) || value <= 0) return '0';
    return (value * POINTS_PER_ETH).toLocaleString();
  }, [ethInput]);

  const lastRoundExists = Boolean(playerState && playerState[1] !== ZeroHash);

  const formatPoints = (value?: string) => (value ? Number(value).toLocaleString() : '0');

  const handleBuyPoints = async () => {
    if (!isConnected || !address) {
      setStatusMessage('Connect your wallet to buy points.');
      return;
    }
    if (!ethInput || Number(ethInput) <= 0) {
      setStatusMessage('Enter a valid ETH amount.');
      return;
    }

    const signer = await signerPromise;
    if (!signer) {
      setStatusMessage('No signer available.');
      return;
    }

    try {
      setIsSubmitting(true);
      setStatusMessage('Sending transaction...');
      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.buyPoints({ value: parseEther(ethInput) });
      setStatusMessage('Waiting for confirmation...');
      await tx.wait();
      setStatusMessage('Points added to your encrypted balance.');
      setDecryptedState(null);
      await refetchState();
    } catch (error) {
      console.error(error);
      setStatusMessage('Failed to buy points.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlayRound = async () => {
    if (!isConnected || !address) {
      setStatusMessage('Connect your wallet first.');
      return;
    }
    if (!instance) {
      setStatusMessage('Encryption service is still loading.');
      return;
    }

    const signer = await signerPromise;
    if (!signer) {
      setStatusMessage('No signer available.');
      return;
    }

    try {
      setIsSubmitting(true);
      setStatusMessage('Encrypting your guess...');

      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      input.add32(guess);
      const encryptedInput = await input.encrypt();

      const contract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await contract.playRound(encryptedInput.handles[0], encryptedInput.inputProof);
      setStatusMessage('Rolling the dice...');
      await tx.wait();
      setStatusMessage('Round completed. Decrypt to see results.');
      setDecryptedState(null);
      await refetchState();
    } catch (error) {
      console.error(error);
      setStatusMessage('Failed to play a round.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const decryptState = async () => {
    if (!instance || !address || !playerState) {
      setStatusMessage('Missing data to decrypt.');
      return;
    }

    const balanceHandle = playerState[0];
    if (balanceHandle === ZeroHash) {
      setDecryptedState({ balance: '0' });
      return;
    }

    setIsDecrypting(true);
    try {
      const keypair = instance.generateKeypair();
      const handleContractPairs = [
        { handle: playerState[0], contractAddress: CONTRACT_ADDRESS },
        ...(playerState[1] === ZeroHash ? [] : [{ handle: playerState[1], contractAddress: CONTRACT_ADDRESS }]),
        ...(playerState[2] === ZeroHash ? [] : [{ handle: playerState[2], contractAddress: CONTRACT_ADDRESS }]),
        ...(playerState[3] === ZeroHash ? [] : [{ handle: playerState[3], contractAddress: CONTRACT_ADDRESS }]),
      ];
      const startTimestamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [CONTRACT_ADDRESS];
      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimestamp, durationDays);

      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer unavailable');
      }

      const signature = await signer.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message
      );

      const result = await instance.userDecrypt(
        handleContractPairs,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimestamp,
        durationDays
      );

      const decryptedBalance = result[playerState[0] as string] ?? '0';
      const decryptedDice = playerState[1] === ZeroHash ? undefined : result[playerState[1] as string];
      const decryptedGuess = playerState[2] === ZeroHash ? undefined : result[playerState[2] as string];
      const decryptedReward = playerState[3] === ZeroHash ? undefined : result[playerState[3] as string];

      setDecryptedState({
        balance: decryptedBalance,
        dice: decryptedDice,
        guess: decryptedGuess,
        reward: decryptedReward,
      });
      setStatusMessage('Decrypted successfully.');
    } catch (error) {
      console.error(error);
      setStatusMessage('Failed to decrypt state.');
    } finally {
      setIsDecrypting(false);
    }
  };

  const renderRoundDetails = () => {
    if (!isConnected) {
      return <p className="muted">Connect your wallet to start playing.</p>;
    }

    if (!playerState || playerState[0] === ZeroHash) {
      return <p className="muted">Buy points to unlock your encrypted score.</p>;
    }

    if (!decryptedState) {
      return (
        <button className="button ghost" onClick={decryptState} disabled={isDecrypting || zamaLoading}>
          {isDecrypting ? 'Decrypting...' : 'Decrypt my latest round'}
        </button>
      );
    }

    const guessLabel = decryptedState.guess === '1' ? 'Big (4-6)' : 'Small (1-3)';

    return (
      <div className="round-grid">
        <div className="round-card">
          <span className="label">Balance</span>
          <strong>{formatPoints(decryptedState.balance)} pts</strong>
        </div>
        <div className="round-card">
          <span className="label">Dice</span>
          <strong>{decryptedState.dice ?? '—'}</strong>
        </div>
        <div className="round-card">
          <span className="label">Guess</span>
          <strong>{decryptedState.guess ? guessLabel : '—'}</strong>
        </div>
        <div className="round-card">
          <span className="label">Reward</span>
          <strong>{decryptedState.reward ? `${formatPoints(decryptedState.reward)} pts` : '—'}</strong>
        </div>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <Header />
      <main className="content-area">
        <section className="hero">
          <div>
            <p className="eyebrow">Zama FHE · Sepolia</p>
            <h1 className="title">Silent Odds Dice</h1>
            <p className="subtitle">
              Exchange ETH for encrypted points, roll on-chain dice, and reveal your winnings only to yourself.
            </p>
            <div className="badges">
              <span className="badge">1 ETH = {POINTS_PER_ETH.toLocaleString()} pts</span>
              <span className="badge">{REWARD_POINTS.toLocaleString()} pts per correct guess</span>
            </div>
          </div>
          <div className="status-box">
            <p className="status-label">Connection</p>
            <p className="status-value">{isConnected ? 'Wallet connected' : 'Not connected'}</p>
            <p className="status-label">Zama relayer</p>
            <p className="status-value">{zamaLoading ? 'Loading...' : zamaError ? 'Unavailable' : 'Ready'}</p>
            {statusMessage && <p className="muted">{statusMessage}</p>}
          </div>
        </section>

        <section className="grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Step 1</p>
                <h2>Buy encrypted points</h2>
              </div>
              <span className="pill">On-chain</span>
            </div>
            <div className="form">
              <label>ETH to spend</label>
              <div className="input-row">
                <input
                  type="number"
                  min="0"
                  value={ethInput}
                  onChange={(e) => setEthInput(e.target.value)}
                  placeholder="0.1"
                />
                <button className="button primary" onClick={handleBuyPoints} disabled={isSubmitting || zamaLoading}>
                  {isSubmitting ? 'Processing...' : 'Buy points'}
                </button>
              </div>
              <p className="muted">
                You will receive ~{pointsPreview} pts. Points are stored as encrypted balances that only you can
                decrypt.
              </p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Step 2</p>
                <h2>Guess big or small</h2>
              </div>
              <span className="pill ghost">Randomized on-chain</span>
            </div>
            <div className="guess-toggle">
              <button
                className={`toggle ${guess === 1 ? 'active' : ''}`}
                onClick={() => setGuess(1)}
                disabled={isSubmitting}
              >
                Big (4-6)
              </button>
              <button
                className={`toggle ${guess === 2 ? 'active' : ''}`}
                onClick={() => setGuess(2)}
                disabled={isSubmitting}
              >
                Small (1-3)
              </button>
            </div>
            <button className="button accent" onClick={handlePlayRound} disabled={isSubmitting || zamaLoading}>
              {isSubmitting ? 'Submitting...' : 'Roll encrypted dice'}
            </button>
            <p className="muted">
              Your guess is encrypted in the browser. The contract rolls FHE dice and awards {REWARD_POINTS.toLocaleString()} pts on a correct call.
            </p>
          </div>
        </section>

        <section className="panel wide">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Encrypted scoreboard</p>
              <h2>Last round</h2>
            </div>
            {lastRoundExists && decryptedState && (
              <span className="pill success">{decryptedState.reward ? 'Ready' : 'Decrypted'}</span>
            )}
          </div>
          {isStateLoading ? <p className="muted">Loading state...</p> : renderRoundDetails()}
        </section>
      </main>
    </div>
  );
}
