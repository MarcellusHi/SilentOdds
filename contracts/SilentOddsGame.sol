// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint32, euint64, externalEuint32} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title SilentOddsGame
/// @notice FHE-powered dice game where players win encrypted points by guessing big or small.
contract SilentOddsGame is ZamaEthereumConfig {
    uint256 public constant POINTS_PER_ETH = 1_000_000;
    uint256 public constant REWARD_POINTS = 10_000;

    struct RoundInfo {
        euint32 dice;
        euint32 guess;
        euint64 reward;
    }

    mapping(address => euint64) private _balances;
    mapping(address => RoundInfo) private _rounds;
    mapping(address => bool) private _hasJoined;

    event PointsPurchased(address indexed player, uint256 ethAmount, uint256 pointsMinted);
    event RoundPlayed(address indexed player, euint32 dice, euint32 guess, euint64 reward);

    /// @notice Convert ETH to encrypted points at a 1 ETH = 1,000,000 points rate.
    function buyPoints() external payable {
        require(msg.value > 0, "ETH required");

        uint256 points = (msg.value * POINTS_PER_ETH) / 1 ether;
        require(points > 0, "Invalid amount");

        euint64 minted = FHE.asEuint64(uint64(points));
        euint64 newBalance = FHE.add(_balances[msg.sender], minted);

        _balances[msg.sender] = newBalance;
        _hasJoined[msg.sender] = true;

        _allowBalance(msg.sender, newBalance);

        emit PointsPurchased(msg.sender, msg.value, points);
    }

    /// @notice Play one round by submitting an encrypted guess: 1 = big (4-6), 2 = small (1-3).
    /// @param encryptedGuess User guess encrypted in the browser.
    /// @param inputProof Proof for the encrypted input.
    /// @return rewardPoints Encrypted reward added to the balance (10,000 or 0).
    /// @return diceRoll Encrypted dice outcome (1-6).
    function playRound(
        externalEuint32 encryptedGuess,
        bytes calldata inputProof
    ) external returns (euint64 rewardPoints, euint32 diceRoll) {
        require(_hasJoined[msg.sender], "Purchase points first");

        euint32 guess = FHE.fromExternal(encryptedGuess, inputProof);
        diceRoll = FHE.add(FHE.rem(FHE.randEuint32(), 6), FHE.asEuint32(1)); // 1-6

        ebool diceIsBig = FHE.gt(diceRoll, FHE.asEuint32(3));
        ebool guessIsBig = FHE.eq(guess, FHE.asEuint32(1));

        euint32 diceFlag = FHE.select(diceIsBig, FHE.asEuint32(1), FHE.asEuint32(0));
        euint32 guessFlag = FHE.select(guessIsBig, FHE.asEuint32(1), FHE.asEuint32(0));

        ebool correct = FHE.eq(diceFlag, guessFlag);
        rewardPoints = FHE.select(correct, FHE.asEuint64(uint64(REWARD_POINTS)), FHE.asEuint64(0));

        euint64 newBalance = FHE.add(_balances[msg.sender], rewardPoints);
        _balances[msg.sender] = newBalance;

        RoundInfo storage info = _rounds[msg.sender];
        info.dice = diceRoll;
        info.guess = guess;
        info.reward = rewardPoints;

        _allowRound(msg.sender, info, newBalance);

        emit RoundPlayed(msg.sender, diceRoll, guess, rewardPoints);

        return (rewardPoints, diceRoll);
    }

    /// @notice Get a player's encrypted balance.
    /// @param player Address to query.
    function getBalance(address player) external view returns (euint64) {
        return _balances[player];
    }

    /// @notice Get the current player state.
    /// @param player Address to query.
    /// @return balance Encrypted points balance.
    /// @return dice Encrypted last dice roll (0 if not played).
    /// @return guess Encrypted last guess (0 if not played).
    /// @return reward Encrypted reward from the last round.
    function getPlayerState(
        address player
    ) external view returns (euint64 balance, euint32 dice, euint32 guess, euint64 reward) {
        RoundInfo storage info = _rounds[player];
        return (_balances[player], info.dice, info.guess, info.reward);
    }

    /// @notice Check if the player has joined by purchasing points.
    /// @param player Address to check.
    function hasJoined(address player) external view returns (bool) {
        return _hasJoined[player];
    }

    function _allowBalance(address player, euint64 balance) private {
        FHE.allowThis(balance);
        FHE.allow(balance, player);
    }

    function _allowRound(address player, RoundInfo storage info, euint64 balance) private {
        FHE.allowThis(info.dice);
        FHE.allow(info.dice, player);
        FHE.allowThis(info.guess);
        FHE.allow(info.guess, player);
        FHE.allowThis(info.reward);
        FHE.allow(info.reward, player);
        _allowBalance(player, balance);
    }
}
