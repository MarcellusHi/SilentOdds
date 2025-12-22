import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { SilentOddsGame, SilentOddsGame__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("SilentOddsGame")) as SilentOddsGame__factory;
  const contract = (await factory.deploy()) as SilentOddsGame;
  const contractAddress = await contract.getAddress();

  return { contract, contractAddress };
}

describe("SilentOddsGame", function () {
  let signers: Signers;
  let contract: SilentOddsGame;
  let contractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn("Skip mock-only tests on live networks");
      this.skip();
    }

    ({ contract, contractAddress } = await deployFixture());
  });

  it("converts ETH to encrypted points", async function () {
    const tx = await contract.connect(signers.alice).buyPoints({ value: ethers.parseEther("1") });
    await tx.wait();

    const encryptedBalance = await contract.getBalance(signers.alice.address);
    const clearBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      encryptedBalance,
      contractAddress,
      signers.alice,
    );

    expect(clearBalance).to.equal(1_000_000n);
    expect(await contract.hasJoined(signers.alice.address)).to.equal(true);
  });

  it("prevents playing before joining", async function () {
    const encryptedGuess = await fhevm
      .createEncryptedInput(contractAddress, signers.bob.address)
      .add32(1)
      .encrypt();

    await expect(
      contract.connect(signers.bob).playRound(encryptedGuess.handles[0], encryptedGuess.inputProof),
    ).to.be.revertedWith("Purchase points first");
  });

  it("plays a round and tracks encrypted state", async function () {
    const startTx = await contract.connect(signers.alice).buyPoints({ value: ethers.parseEther("1") });
    await startTx.wait();

    const startBalance = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await contract.getBalance(signers.alice.address),
      contractAddress,
      signers.alice,
    );

    const guess = 1;
    const encryptedGuess = await fhevm
      .createEncryptedInput(contractAddress, signers.alice.address)
      .add32(guess)
      .encrypt();

    const playTx = await contract
      .connect(signers.alice)
      .playRound(encryptedGuess.handles[0], encryptedGuess.inputProof);
    await playTx.wait();

    const [balance, dice, storedGuess, reward] = await contract.getPlayerState(signers.alice.address);

    const clearDice = await fhevm.userDecryptEuint(FhevmType.euint32, dice, contractAddress, signers.alice);
    const clearGuess = await fhevm.userDecryptEuint(FhevmType.euint32, storedGuess, contractAddress, signers.alice);
    const clearReward = await fhevm.userDecryptEuint(FhevmType.euint64, reward, contractAddress, signers.alice);
    const clearBalance = await fhevm.userDecryptEuint(FhevmType.euint64, balance, contractAddress, signers.alice);

    expect(clearDice >= 1n && clearDice <= 6n).to.equal(true);
    expect(clearGuess).to.equal(BigInt(guess));
    expect([0n, 10_000n]).to.include(clearReward);
    expect(clearBalance).to.equal(startBalance + clearReward);
  });
});
