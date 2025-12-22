# SilentOdds

SilentOdds is a privacy-first dice game built on Zama FHEVM. Players buy encrypted points with ETH, submit encrypted big/small
guesses, and receive encrypted rewards based on an on-chain dice roll. All balances, guesses, and outcomes stay encrypted end-to-end.

## What It Does
- Converts ETH to encrypted points at a fixed rate and records balances privately on-chain.
- Generates a private dice roll (1-6) using FHE randomness for each round.
- Accepts encrypted guesses (1 = big, 2 = small), compares them privately, and pays encrypted rewards.
- Exposes encrypted player state so only the player can decrypt their own results.

## Game Rules
1. Buy points: 1 ETH = 1,000,000 points (encrypted).
2. Start a round: the contract rolls a die (1-6) using FHE randomness.
3. Submit a guess: 1 for big (4-6), 2 for small (1-3), encrypted in the client.
4. Reward: correct guess grants 10,000 points; incorrect guess grants 0 points.

## Contract Details
Contract: `SilentOddsGame` in `contracts/SilentOddsGame.sol`

Constants:

| Constant | Value | Meaning |
| --- | --- | --- |
| `POINTS_PER_ETH` | 1,000,000 | Points minted per 1 ETH |
| `REWARD_POINTS` | 10,000 | Points awarded per correct guess |

Encrypted state:
- `_balances[address]` stores each player's encrypted points.
- `_rounds[address]` stores the encrypted dice, guess, and reward of the last round.
- `_hasJoined[address]` tracks if a player has purchased points.

Core methods:
- `buyPoints()` mints encrypted points from ETH and updates the encrypted balance.
- `playRound(encryptedGuess, inputProof)` rolls, compares, and awards encrypted points.
- `getBalance(address)` and `getPlayerState(address)` return encrypted values only.
- `hasJoined(address)` confirms whether a player has joined.

Privacy model:
- Dice, guesses, and rewards are encrypted on-chain (FHE types like `euint32`, `euint64`).
- The contract uses `FHE.allow` to grant the player access to decrypt their own data.
- View functions return encrypted values and do not depend on `msg.sender`.

## System Design
On-chain:
- `SilentOddsGame` runs all game logic and randomness on-chain with FHE.

Off-chain:
- The frontend encrypts inputs and decrypts outputs using the Zama relayer SDK.
- Read operations use `viem`, write operations use `ethers` (per project rules).

CLI tasks:
- Hardhat tasks in `tasks/` support local and testnet interaction, including encryption/decryption for testing.

## Advantages
- Privacy by default: guesses, outcomes, and balances are never revealed on-chain.
- Fairness: dice randomness and result comparison happen on-chain.
- No off-chain game server or trusted operator required.
- Simple economics: fixed exchange rate and fixed reward remove hidden odds.
- Minimal data leakage: only encrypted values and public events are emitted.
- No user profiling and no storage of personal data.

## Problems Solved
- Prevents front-running or copycat guessing by keeping guesses encrypted.
- Removes the need for a centralized random number generator.
- Demonstrates a practical FHE use-case where both state and logic remain private.
- Keeps game progress verifiable while protecting player strategies and outcomes.

## Technology Stack
- Solidity 0.8.27 with Zama FHEVM contracts (`@fhevm/solidity`)
- Hardhat + hardhat-deploy + TypeChain + Ethers v6
- Zama FHEVM Hardhat plugin and relayer SDK
- React + Vite frontend
- RainbowKit for wallet connection
- Viem for reads, Ethers for writes (frontend rule)

## Repository Layout
- `contracts/` smart contracts (game logic).
- `deploy/` deployment scripts.
- `tasks/` Hardhat tasks for CLI interactions.
- `test/` contract tests.
- `deployments/sepolia/` deployed contract artifacts and ABI (source for frontend ABI).
- `app/` React + Vite frontend.
- `docs/` Zama documentation references.

## Getting Started

### Requirements
- Node.js 20+
- npm 7+

### Install Dependencies
Root:
```bash
npm install
```

Frontend:
```bash
cd app
npm install
```

### Local Development (Contracts)
1. Start a local node:
   ```bash
   npm run chain
   ```
2. Deploy the contract:
   ```bash
   npm run deploy:localhost
   ```
3. Run tests:
   ```bash
   npm run test
   ```

### CLI Tasks (Examples)
```bash
npx hardhat task:address --network localhost
npx hardhat task:buy --network localhost --eth 0.1
npx hardhat task:play --network localhost --guess 1
npx hardhat task:state --network localhost
```

### Sepolia Deployment
1. Create a `.env` file (do not commit it) with:
   ```bash
   PRIVATE_KEY=your_private_key_here
   INFURA_API_KEY=your_infura_key_here
   ETHERSCAN_API_KEY=optional_for_verification
   ```
   Only private keys are supported. Do not use a mnemonic.

2. Run tests before deploying:
   ```bash
   npm run test
   ```

3. Deploy:
   ```bash
   npm run deploy:sepolia
   ```

4. Fetch the deployed address:
   ```bash
   npx hardhat task:address --network sepolia
   ```

### Frontend Integration Notes
- ABI must be copied from `deployments/sepolia/SilentOddsGame.json` into the frontend source (do not import JSON).
- The frontend must use Sepolia, not localhost.
- No environment variables in the frontend.
- No `localStorage` usage.
- Do not use Tailwind.
- Do not modify frontend `hooks/` files.
- The frontend must not import files from the repository root.

## Security and Privacy Notes
- The contract is not audited; use on testnet only.
- Funds used to buy points are not withdrawable in this version.
- Encryption keys remain client-side; keep wallets secure.

## Future Roadmap
- Variable bet sizes and adjustable reward curves.
- Multi-round sessions with encrypted streak tracking.
- Privacy-preserving leaderboards using aggregated stats.
- Analytics dashboard derived from events without revealing private values.
- Gas optimization and contract size reduction.
- Support for additional testnets and mainnet readiness.
- UI refinements and accessibility improvements.

## License
BSD-3-Clause-Clear. See `LICENSE`.
