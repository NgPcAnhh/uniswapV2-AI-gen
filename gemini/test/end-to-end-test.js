const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Uniswap V2 End-to-End Test", function () {
    let deployer;
    let factory, router, weth;
    let tokenA, tokenB, tokenC;

    // Deploy all necessary contracts before each test
    beforeEach(async function () {
        [deployer] = await ethers.getSigners();

        // Deploy Factory
        const Factory = await ethers.getContractFactory("UniswapV2Factory");
        factory = await Factory.deploy(deployer.address);

        // Deploy WETH
        const WETH = await ethers.getContractFactory("WETH9");
        weth = await WETH.deploy();

        // Deploy Router
        const Router = await ethers.getContractFactory("UniswapV2Router02");
        router = await Router.deploy(await factory.getAddress(), await weth.getAddress());
        
        // Deploy ERC20 Tokens
        const initialSupply = ethers.parseUnits("1000000", 18);
        const ERC20 = await ethers.getContractFactory("TestERC20");
        tokenA = await ERC20.deploy("Token A", "TKNA", initialSupply);
        tokenB = await ERC20.deploy("Token B", "TKNB", initialSupply);
        tokenC = await ERC20.deploy("Token C", "TKNC", initialSupply);

        // Approve router to spend tokens
        await tokenA.approve(await router.getAddress(), ethers.MaxUint256);
        await tokenB.approve(await router.getAddress(), ethers.MaxUint256);
        await tokenC.approve(await router.getAddress(), ethers.MaxUint256);
    });

    it("should deploy contracts, add liquidity, and perform swaps correctly", async function () {
        const deadline = Math.floor(Date.now() / 1000) + 60 * 20;

        // 1. Add Liquidity for A-B pool
        const amountA_liquidity = ethers.parseUnits("50000", 18);
        const amountB_liquidity = ethers.parseUnits("50000", 18);
        await router.addLiquidity(
            await tokenA.getAddress(),
            await tokenB.getAddress(),
            amountA_liquidity,
            amountB_liquidity,
            0, 0,
            deployer.address,
            deadline
        );

        // 2. Add Liquidity for B-C pool
        const amountB_liquidity2 = ethers.parseUnits("70000", 18);
        const amountC_liquidity = ethers.parseUnits("70000", 18);
        await router.addLiquidity(
            await tokenB.getAddress(),
            await tokenC.getAddress(),
            amountB_liquidity2,
            amountC_liquidity,
            0, 0,
            deployer.address,
            deadline
        );

        // --- 3. Perform Single-Hop Swap (A -> B) ---
        const amountIn_single = ethers.parseUnits("1000", 18);
        const path_single = [await tokenA.getAddress(), await tokenB.getAddress()];

        const balanceABefore_single = await tokenA.balanceOf(deployer.address);
        const balanceBBefore_single = await tokenB.balanceOf(deployer.address);

        await router.swapExactTokensForTokens(
            amountIn_single,
            0,
            path_single,
            deployer.address,
            deadline
        );

        const balanceAAfter_single = await tokenA.balanceOf(deployer.address);
        const balanceBAfter_single = await tokenB.balanceOf(deployer.address);

        // Assertions for single-hop swap
        expect(balanceAAfter_single).to.be.lt(balanceABefore_single);
        expect(balanceBAfter_single).to.be.gt(balanceBBefore_single);
        expect(balanceABefore_single - balanceAAfter_single).to.equal(amountIn_single);

        // --- 4. Perform Multi-Hop Swap (A -> B -> C) ---
        const amountIn_multi = ethers.parseUnits("2500", 18);
        const path_multi = [await tokenA.getAddress(), await tokenB.getAddress(), await tokenC.getAddress()];

        const balanceABefore_multi = await tokenA.balanceOf(deployer.address);
        const balanceCBefore_multi = await tokenC.balanceOf(deployer.address);

        await router.swapExactTokensForTokens(
            amountIn_multi,
            0,
            path_multi,
            deployer.address,
            deadline
        );

        const balanceAAfter_multi = await tokenA.balanceOf(deployer.address);
        const balanceCAfter_multi = await tokenC.balanceOf(deployer.address);

        // Assertions for multi-hop swap
        expect(balanceAAfter_multi).to.be.lt(balanceABefore_multi);
        expect(balanceCAfter_multi).to.be.gt(balanceCBefore_multi);
        expect(balanceABefore_multi - balanceAAfter_multi).to.equal(amountIn_multi);
    });
});
