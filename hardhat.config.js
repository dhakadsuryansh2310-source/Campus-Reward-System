require("@nomicfoundation/hardhat-ethers");
require("dotenv").config();

const networks = {
    hardhat: {
        chainId: 31337
    },
    localhost: {
        url: "http://127.0.0.1:8545",
        chainId: 31337
    }
};

// Enable Sepolia network only when both credentials are configured in .env
if (process.env.SEPOLIA_RPC_URL && process.env.PRIVATE_KEY) {
    networks.sepolia = {
        url: process.env.SEPOLIA_RPC_URL,
        chainId: 11155111,
        accounts: [process.env.PRIVATE_KEY]
    };
}

module.exports = {
    solidity: "0.8.20",
    networks
};
