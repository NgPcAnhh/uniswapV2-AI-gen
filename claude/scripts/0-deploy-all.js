const { ethers } = require("hardhat");
const fs = require("fs");

async function deployCore() {
    console.log("🚀 Deploying Uniswap V2 Core Contracts...\n");

    const [deployer] = await ethers.getSigners();
    console.log("Deployer address:", deployer.address);
    console.log("Deployer balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH\n");

    // Deploy WETH9
    console.log("📦 Deploying WETH9...");
    const WETH9 = await ethers.getContractFactory("WETH9");
    const weth = await WETH9.deploy();
    await weth.waitForDeployment();
    const wethAddress = await weth.getAddress();
    console.log("✅ WETH9 deployed to:", wethAddress);

    // Deploy Factory
    console.log("\n📦 Deploying UniswapV2Factory...");
    const Factory = await ethers.getContractFactory("UniswapV2Factory");
    const factory = await Factory.deploy(deployer.address);
    await factory.waitForDeployment();
    const factoryAddress = await factory.getAddress();
    console.log("✅ UniswapV2Factory deployed to:", factoryAddress);

    // Deploy Router
    console.log("\n📦 Deploying UniswapV2Router02...");
    const Router = await ethers.getContractFactory("UniswapV2Router02");
    const router = await Router.deploy(factoryAddress, wethAddress);
    await router.waitForDeployment();
    const routerAddress = await router.getAddress();
    console.log("✅ UniswapV2Router02 deployed to:", routerAddress);

    return {
        network: "hardhat",
        chainId: 31337,
        contracts: {
            WETH9: wethAddress,
            UniswapV2Factory: factoryAddress,
            UniswapV2Router02: routerAddress
        },
        deployer: deployer.address,
        deployedAt: new Date().toISOString()
    };
}

async function deployTokens(deployments) {
    console.log("\n🪙 Deploying Test Tokens...\n");
    
    const [deployer, user1, user2] = await ethers.getSigners();
    console.log("Deployer address:", deployer.address);
    console.log("User1 address:", user1.address);
    console.log("User2 address:", user2.address);

    // Token configurations
    const tokens = [
        { name: "Token A", symbol: "TKA", supply: "1000000" },
        { name: "Token B", symbol: "TKB", supply: "1000000" },
        { name: "Token C", symbol: "TKC", supply: "1000000" },
        { name: "Token D", symbol: "TKD", supply: "1000000" },
        { name: "Token E", symbol: "TKE", supply: "1000000" }
    ];

    const deployedTokens = {};
    const TestToken = await ethers.getContractFactory("TestToken");

    for (const tokenConfig of tokens) {
        console.log(`\n📦 Deploying ${tokenConfig.name} (${tokenConfig.symbol})...`);
        
        const initialSupply = ethers.parseEther(tokenConfig.supply);
        const token = await TestToken.deploy(
            tokenConfig.name,
            tokenConfig.symbol,
            initialSupply
        );
        
        await token.waitForDeployment();
        const tokenAddress = await token.getAddress();
        
        console.log(`✅ ${tokenConfig.symbol} deployed to: ${tokenAddress}`);
        deployedTokens[tokenConfig.symbol] = tokenAddress;

        // Mint additional tokens to test users
        console.log(`💰 Minting tokens to test users...`);
        const mintAmount = ethers.parseEther("10000");
        
        await token.mint(user1.address, mintAmount);
        await token.mint(user2.address, mintAmount);
        
        console.log(`   Minted ${ethers.formatEther(mintAmount)} ${tokenConfig.symbol} to each user`);
    }

    // Update deployments
    deployments.tokens = deployedTokens;
    deployments.users = {
        deployer: deployer.address,
        user1: user1.address,
        user2: user2.address
    };

    return deployments;
}

async function addLiquidity(deployments) {
    console.log("\n🏊 Adding Liquidity to Pools...\n");

    const [deployer] = await ethers.getSigners();
    console.log("Adding liquidity as:", deployer.address);

    // Get contract instances
    const factory = await ethers.getContractAt("UniswapV2Factory", deployments.contracts.UniswapV2Factory);
    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);
    
    const tokenSymbols = ["TKA", "TKB", "TKC", "TKD", "TKE"];
    const tokenContracts = {};

    for (const symbol of tokenSymbols) {
        tokenContracts[symbol] = await ethers.getContractAt("TestToken", deployments.tokens[symbol]);
    }

    console.log("\n📊 Initial token balances:");
    for (const symbol of tokenSymbols) {
        const balance = await tokenContracts[symbol].balanceOf(deployer.address);
        console.log(`  ${symbol}: ${ethers.formatEther(balance)}`);
    }

    const poolsConfig = [
        { symbolA: "TKA", symbolB: "TKB", amountA: "50000", amountB: "25000" },
        { symbolA: "TKA", symbolB: "TKC", amountA: "40000", amountB: "65000" },
        { symbolA: "TKB", symbolB: "TKD", amountA: "35000", amountB: "20000" },
        { symbolA: "TKC", symbolB: "TKD", amountA: "45000", amountB: "15000" },
        { symbolA: "TKD", symbolB: "TKE", amountA: "28000", amountB: "50000" },
        { symbolA: "TKB", symbolB: "TKE", amountA: "22000", amountB: "42000" }
    ];

    const routerAddress = await router.getAddress();
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

    // Approve all tokens for router
    console.log("\n🔑 Approving tokens for Router...");
    const totalApprovals = {};
    
    // Calculate total amounts needed for each token
    for (const pool of poolsConfig) {
        const amountA = ethers.parseEther(pool.amountA);
        const amountB = ethers.parseEther(pool.amountB);
        
        totalApprovals[pool.symbolA] = (totalApprovals[pool.symbolA] || 0n) + amountA;
        totalApprovals[pool.symbolB] = (totalApprovals[pool.symbolB] || 0n) + amountB;
    }

    // Approve tokens
    for (const [symbol, amount] of Object.entries(totalApprovals)) {
        await tokenContracts[symbol].approve(routerAddress, amount);
        console.log(`✅ Approved ${ethers.formatEther(amount)} ${symbol}`);
    }

    deployments.pools = {};

    // Add liquidity for each pool
    for (let i = 0; i < poolsConfig.length; i++) {
        const pool = poolsConfig[i];
        console.log(`\n🏊 Adding liquidity ${i + 1}/${poolsConfig.length}: ${pool.symbolA}-${pool.symbolB}`);
        
        const amountA = ethers.parseEther(pool.amountA);
        const amountB = ethers.parseEther(pool.amountB);
        
        console.log(`  Adding ${ethers.formatEther(amountA)} ${pool.symbolA} + ${ethers.formatEther(amountB)} ${pool.symbolB}`);
        
        const tx = await router.addLiquidity(
            deployments.tokens[pool.symbolA],
            deployments.tokens[pool.symbolB],
            amountA,
            amountB,
            amountA * 95n / 100n, // 5% slippage tolerance
            amountB * 95n / 100n,
            deployer.address,
            deadline
        );
        
        const receipt = await tx.wait();
        console.log(`  ✅ Pool created! TX: ${receipt.hash}`);
        
        // Get pair address
        const pairAddress = await factory.getPair(
            deployments.tokens[pool.symbolA],
            deployments.tokens[pool.symbolB]
        );
        
        const pair = await ethers.getContractAt("UniswapV2Pair", pairAddress);
        const [reserve0, reserve1] = await pair.getReserves();
        const token0 = await pair.token0();
        const token1 = await pair.token1();
        const totalSupply = await pair.totalSupply();
        
        // Store pool info
        const poolKey = `${pool.symbolA}-${pool.symbolB}`;
        deployments.pools[poolKey] = {
            pairAddress,
            tokenSymbols: [pool.symbolA, pool.symbolB],
            reserves: {
                token0: reserve0.toString(),
                token1: reserve1.toString()
            },
            totalSupply: totalSupply.toString(),
            token0Address: token0,
            token1Address: token1
        };
        
        console.log(`  📊 Pool reserves: ${ethers.formatEther(reserve0)} / ${ethers.formatEther(reserve1)}`);
    }

    // Check total pairs created
    const allPairsLength = await factory.allPairsLength();
    console.log(`\n📊 Total pairs created: ${allPairsLength}`);

    return deployments;
}

async function testMultiHopSwap(deployments) {
    console.log("\n🔄🔄 Dynamic Multi-Hop Swap (Best Route Finder)\n");

    const [deployer, user1, user2] = await ethers.getSigners();
    const swapper = user2;

    console.log("Swapper address:", swapper.address);

    const router = await ethers.getContractAt("UniswapV2Router02", deployments.contracts.UniswapV2Router02);

    const tokenSymbols = Object.keys(deployments.tokens || {});
    const tokenContracts = {};
    for (const symbol of tokenSymbols) {
        tokenContracts[symbol] = await ethers.getContractAt("TestToken", deployments.tokens[symbol]);
    }

    console.log("\n📊 Initial Balances:");
    const initialBalances = {};
    for (const symbol of ["TKA", "TKE"]) {
        const balance = await tokenContracts[symbol].balanceOf(swapper.address);
        initialBalances[symbol] = balance;
        console.log(`  ${symbol}: ${ethers.formatEther(balance)}`);
    }

    const amountIn = ethers.parseEther("2000");
    let startBalanceBefore = initialBalances["TKA"];
    if (startBalanceBefore < amountIn) {
        console.log(`\n💰 TKA balance insufficient. Minting extra tokens for swapper...`);
        await tokenContracts["TKA"].mint(swapper.address, amountIn * 2n);
        startBalanceBefore = await tokenContracts["TKA"].balanceOf(swapper.address);
        initialBalances["TKA"] = startBalanceBefore;
        console.log(`✅ New TKA balance: ${ethers.formatEther(startBalanceBefore)}`);
    }

    // Test different routes from TKA to TKE
    const candidatePaths = [
        ["TKA", "TKB", "TKE"],    // TKA -> TKB -> TKE
        ["TKA", "TKC", "TKD", "TKE"],  // TKA -> TKC -> TKD -> TKE
        ["TKA", "TKB", "TKD", "TKE"]   // TKA -> TKB -> TKD -> TKE
    ];

    console.log(`\n🧭 Found ${candidatePaths.length} candidate route(s) from TKA to TKE:`);

    const routeEvaluations = [];
    for (const symbolsPath of candidatePaths) {
        const addressPath = symbolsPath.map((symbol) => deployments.tokens[symbol]);
        let amounts;
        try {
            amounts = await router.getAmountsOut(amountIn, addressPath);
        } catch (error) {
            console.log(`  ⚠️  Route ${symbolsPath.join(" → ")} failed to quote: ${error.reason || error.message}`);
            continue;
        }
        const finalOut = amounts[amounts.length - 1];
        routeEvaluations.push({ symbolsPath, addressPath, amounts, finalOut });
        console.log(`  • ${symbolsPath.join(" → ")} → Expected ${ethers.formatEther(finalOut)} TKE`);
    }

    if (routeEvaluations.length === 0) {
        console.error("❌ All candidate routes failed to produce a quote. Aborting swap.");
        return;
    }

    routeEvaluations.sort((a, b) => (b.finalOut > a.finalOut ? 1 : b.finalOut < a.finalOut ? -1 : 0));
    const bestRoute = routeEvaluations[0];

    console.log("\n🏆 Best route selected:");
    console.log(`  Path: ${bestRoute.symbolsPath.join(" → ")}`);
    console.log(`  Expected output: ${ethers.formatEther(bestRoute.finalOut)} TKE`);

    const minAmountOut = (bestRoute.finalOut * 97n) / 100n; // 3% slippage
    console.log(`  Minimum acceptable output (slippage 3%): ${ethers.formatEther(minAmountOut)} TKE`);

    console.log("\n🔑 Approving router for swap...");
    const routerAddress = await router.getAddress();
    await tokenContracts["TKA"].connect(swapper).approve(routerAddress, amountIn);
    console.log(`✅ Approved ${ethers.formatEther(amountIn)} TKA for router`);

    console.log("\n🔄🔄 Executing best-route swap...");
    const deadline = Math.floor(Date.now() / 1000) + 60 * 20;
    const swapTx = await router
        .connect(swapper)
        .swapExactTokensForTokens(amountIn, minAmountOut, bestRoute.addressPath, swapper.address, deadline);

    console.log("⏳ Waiting for transaction confirmation...");
    const receipt = await swapTx.wait();
    console.log("✅ Swap completed! TX:", receipt.hash);
    console.log(`⛽ Gas used: ${receipt.gasUsed.toString()}`);

    const finalStartBalance = await tokenContracts["TKA"].balanceOf(swapper.address);
    const finalTargetBalance = await tokenContracts["TKE"].balanceOf(swapper.address);

    const startSpent = startBalanceBefore - finalStartBalance;
    const targetReceived = finalTargetBalance - initialBalances["TKE"];

    console.log("\n📈 Swap outcome:");
    console.log(`  TKA spent: ${ethers.formatEther(startSpent)}`);
    console.log(`  TKE received: ${ethers.formatEther(targetReceived)}`);

    console.log("\n📋 Route summary:");
    console.log(JSON.stringify({
        path: bestRoute.symbolsPath,
        expectedOutput: ethers.formatEther(bestRoute.finalOut),
        minOutput: ethers.formatEther(minAmountOut),
        actual: {
            spent: ethers.formatEther(startSpent),
            received: ethers.formatEther(targetReceived)
        },
        txHash: receipt.hash,
        gasUsed: receipt.gasUsed.toString(),
        timestamp: new Date().toISOString()
    }, null, 2));

    console.log("\n✨ Multi-hop swap with optimal routing completed successfully!");
}

async function main() {
    try {
        // Step 1: Deploy core contracts
        let deployments = await deployCore();
        
        // Step 2: Deploy tokens
        deployments = await deployTokens(deployments);
        
        // Step 3: Add liquidity
        deployments = await addLiquidity(deployments);
        
        // Save final deployments
        fs.writeFileSync("deployments.json", JSON.stringify(deployments, null, 2));
        console.log("\n📄 All deployment info saved to deployments.json");
        
        console.log("\n🎉 Complete deployment successful!");
        console.log("\n📋 Summary:");
        console.log("Core Contracts:");
        Object.entries(deployments.contracts).forEach(([name, address]) => {
            console.log(`  - ${name}: ${address}`);
        });
        console.log("Tokens:");
        Object.entries(deployments.tokens).forEach(([symbol, address]) => {
            console.log(`  - ${symbol}: ${address}`);
        });
        console.log(`Pools: ${Object.keys(deployments.pools).length} created`);
        
        console.log("\n✨ Ready for multi-hop swapping!");
        
        // Step 4: Test multi-hop swap
        await testMultiHopSwap(deployments);
        
        console.log("\n🎊 Complete demo finished successfully!");
        
    } catch (error) {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("❌ Deployment failed:", error);
        process.exit(1);
    });