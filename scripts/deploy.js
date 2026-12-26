const { ethers } = require("hardhat");

async function main() {
    const [deployer] = await ethers.getSigners();
    const network = await ethers.provider.getNetwork();

    console.log("Deploying CRS token...");
    console.log("Network:", network.name, `(chainId: ${network.chainId})`);
    console.log("Deployer Address:", deployer.address);

    const Token = await ethers.getContractFactory("CampusRewardToken");
    const token = await Token.deploy();

    await token.waitForDeployment();

    const address = await token.getAddress();
    const deployTx = token.deploymentTransaction();

    console.log("Contract Address:", address);
    if (deployTx) {
        console.log("Deployment Transaction Hash:", deployTx.hash);
    }
    console.log("Token Name:", await token.name());
    console.log("Token Symbol:", await token.symbol());

    const supply = await token.totalSupply();
    console.log("Total Supply:", ethers.formatUnits(supply, 18));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
