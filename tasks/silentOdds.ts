import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:address", "Prints the SilentOddsGame address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;
  const deployment = await deployments.get("SilentOddsGame");

  console.log("SilentOddsGame address is " + deployment.address);
});

task("task:buy", "Buy encrypted points with ETH")
  .addParam("eth", "ETH amount to send (e.g. 0.1)")
  .addOptionalParam("contract", "Optional SilentOddsGame address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;
    const ethAmount = taskArguments.eth as string;
    const parsedEth = ethers.parseEther(ethAmount);

    const deployment = taskArguments.contract
      ? { address: taskArguments.contract as string }
      : await deployments.get("SilentOddsGame");

    const [signer] = await ethers.getSigners();
    const contract = await ethers.getContractAt("SilentOddsGame", deployment.address);

    const tx = await contract.connect(signer).buyPoints({ value: parsedEth });
    console.log(`Buying points with ${ethAmount} ETH. tx=${tx.hash}`);
    const receipt = await tx.wait();
    console.log(`Status=${receipt?.status}`);
  });

task("task:play", "Play one round: guess 1 for big, 2 for small")
  .addParam("guess", "Your guess (1 = big, 2 = small)")
  .addOptionalParam("contract", "Optional SilentOddsGame address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    const guessNumber = parseInt(taskArguments.guess as string, 10);
    if (guessNumber !== 1 && guessNumber !== 2) {
      throw new Error("guess must be 1 or 2");
    }

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.contract
      ? { address: taskArguments.contract as string }
      : await deployments.get("SilentOddsGame");

    const [signer] = await ethers.getSigners();
    const contract = await ethers.getContractAt("SilentOddsGame", deployment.address);

    const encryptedGuess = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .add32(guessNumber)
      .encrypt();

    const tx = await contract.connect(signer).playRound(encryptedGuess.handles[0], encryptedGuess.inputProof);
    console.log(`Playing round with guess=${guessNumber} tx=${tx.hash}`);
    const receipt = await tx.wait();
    console.log(`Status=${receipt?.status}`);

    const [, dice, , reward] = await contract.getPlayerState(signer.address);
    console.log(`Last dice (encrypted): ${dice}`);
    console.log(`Last reward (encrypted): ${reward}`);
  });

task("task:state", "Decrypt your player state")
  .addOptionalParam("address", "Player address to inspect (defaults to first signer)")
  .addOptionalParam("contract", "Optional SilentOddsGame address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;
    const deployment = taskArguments.contract
      ? { address: taskArguments.contract as string }
      : await deployments.get("SilentOddsGame");

    await fhevm.initializeCLIApi();

    const signers = await ethers.getSigners();
    const targetAddress = (taskArguments.address as string) ?? signers[0].address;
    const contract = await ethers.getContractAt("SilentOddsGame", deployment.address);

    const [balance, dice, guess, reward] = await contract.getPlayerState(targetAddress);
    const signerForDecrypt = signers.find((signer) => signer.address.toLowerCase() === targetAddress.toLowerCase());
    if (!signerForDecrypt) {
      throw new Error("Signer for address not available in local node");
    }

    if (balance === ethers.ZeroHash) {
      console.log("No encrypted balance yet. Did you buy points?");
      return;
    }

    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      balance,
      deployment.address,
      signerForDecrypt,
    );
    console.log(`Balance     : ${clearBalance}`);

    if (dice !== ethers.ZeroHash) {
      const clearDice = await fhevm.userDecryptEuint(FhevmType.euint32, dice, deployment.address, signerForDecrypt);
      const clearGuess = await fhevm.userDecryptEuint(FhevmType.euint32, guess, deployment.address, signerForDecrypt);
      const clearReward = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        reward,
        deployment.address,
        signerForDecrypt,
      );
      console.log(`Last dice   : ${clearDice}`);
      console.log(`Last guess  : ${clearGuess}`);
      console.log(`Last reward : ${clearReward}`);
    } else {
      console.log("No rounds played yet.");
    }
  });
