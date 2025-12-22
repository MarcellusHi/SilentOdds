import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedSilentOddsGame = await deploy("SilentOddsGame", {
    from: deployer,
    log: true,
  });

  console.log(`SilentOddsGame contract: `, deployedSilentOddsGame.address);
};
export default func;
func.id = "deploy_silentOddsGame"; // id required to prevent reexecution
func.tags = ["SilentOddsGame"];
