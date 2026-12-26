# Campus Reward System (CRS)

An ERC-20 blockchain-based reward system built with **Solidity**, **Hardhat**, **OpenZeppelin**, **Ethers.js**, **HTML/CSS/JavaScript**, and **Vite**, designed for deployment on the **Ethereum Sepolia Testnet**.

## Project Structure

```text
CAMPUS REWARD SYSTEM/
├── contracts/
│   └── CampusRewardToken.sol       # ERC-20 token (1,000,000 CRS initial supply)
├── scripts/
│   └── deploy.js                   # Hardhat deployment script
├── test/
│   └── CampusRewardToken.test.js   # 11 automated unit tests (Hardhat + Chai)
├── frontend/
│   ├── index.html                  # CRS dashboard interface
│   ├── style.css                   # Responsive styling
│   └── app.js                      # Ethers.js + MetaMask integration
├── hardhat.config.js               # Localhost & Sepolia network configuration
├── package.json
├── vercel.json                     # Vercel build configuration
├── .env.example                    # Safe environment variable template
├── .env                            # Local secrets (git-ignored)
└── .gitignore
```

## Quick Commands

### 1. Compile the Smart Contract
```powershell
npx.cmd hardhat compile
```

### 2. Run Automated Tests (11 tests)
```powershell
npx.cmd hardhat test
```

### 3. Local Hardhat Blockchain & Deployment
**Terminal 1** (keep running):
```powershell
npx.cmd hardhat node
```

**Terminal 2**:
```powershell
npx.cmd hardhat run scripts/deploy.js --network localhost
```

### 4. Run the Frontend Locally
```powershell
npm.cmd run dev -- frontend
```
Open `http://localhost:5173/`.

- To test against **Hardhat Localhost (31337)** before Sepolia: in [frontend/app.js](frontend/app.js), temporarily set `ALLOW_LOCAL_HARDHAT = true` and paste your localhost deployment address into `LOCAL_CONTRACT_ADDRESS`.
- For **Sepolia / Vercel deployment**: keep `ALLOW_LOCAL_HARDHAT = false` and paste your deployed Sepolia address into `SEPOLIA_CONTRACT_ADDRESS`.

### 5. Build the Frontend for Production
```powershell
npm.cmd run build
```

## Deploy to Ethereum Sepolia Testnet

1. **MetaMask**: Create a dedicated test wallet, switch to the **Sepolia** test network, and fund it with Sepolia test ETH from a faucet.
2. **RPC URL**: Create an Ethereum Sepolia app in Alchemy (or another provider) and copy its HTTPS RPC URL.
3. **Configure `.env`** (never commit or share this file):
   ```text
   SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
   PRIVATE_KEY=YOUR_TEST_WALLET_PRIVATE_KEY
   ```
4. **Deploy**:
   ```powershell
   npx.cmd hardhat run scripts/deploy.js --network sepolia
   ```
   Save the printed **Contract Address** and **Deployment Transaction Hash**.
5. **Connect Frontend**: Paste the Sepolia contract address into `SEPOLIA_CONTRACT_ADDRESS` inside `frontend/app.js`, keep `ALLOW_LOCAL_HARDHAT = false`, and re-test all operations on Sepolia.
6. **Verify on Etherscan**: Open `https://sepolia.etherscan.io/` and inspect your contract address and ERC-20 token transfer hashes.

## GitHub & Vercel Deployment

1. Push the project to a GitHub repository named `Campus-Reward-System`.
   Verify `.env` is **not** staged (`git status`).
2. Import the repository in **Vercel**. The included `vercel.json` builds `frontend/` using Vite (`npx vite build frontend`) and serves `frontend/dist`.
3. Open the deployed Vercel URL, connect MetaMask on Sepolia, and verify all core flows.

## Important Security Reminders

- Use **Sepolia test ETH** and **dedicated test wallets** only.
- **Never** share or commit `.env`, private keys, recovery phrases, or secret RPC API keys.
- Achievement categories (`Volunteering`, `Academic participation`, `Mentoring`) are application-level labels layered over standard ERC-20 `transfer()` calls.
