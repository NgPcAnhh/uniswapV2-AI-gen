const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Uniswap V2 Clone - End to End Tests", function () {
    let factory, router, weth;
    let tokenA, tokenB, tokenC;
    let deployer, user1, user2;
    let deadline;

    beforeEach(async function () {
        [deployer, user1, user2] = await ethers.getSigners();
        deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes

        console.log("🚀 Setting up test environment...");

        // Deploy WETH
        const WETH9 = await ethers.getContractFactory("WETH9");
        weth = await WETH9.deploy();
        await weth.waitForDeployment();

        // Deploy Factory
        const Factory = await ethers.getContractFactory("UniswapV2Factory");
        factory = await Factory.deploy(deployer.address);
        await factory.waitForDeployment();

        // Deploy Router
        const Router = await ethers.getContractFactory("UniswapV2Router02");
        router = await Router.deploy(await factory.getAddress(), await weth.getAddress());
        await router.waitForDeployment();

        // Deploy test tokens
        const TestToken = await ethers.getContractFactory("TestToken");
        
        tokenA = await TestToken.deploy("Token A", "TKA", ethers.parseEther("1000000"));
        await tokenA.waitForDeployment();
        
        tokenB = await TestToken.deploy("Token B", "TKB", ethers.parseEther("1000000"));
        await tokenB.waitForDeployment();
        
        tokenC = await TestToken.deploy("Token C", "TKC", ethers.parseEther("1000000"));
        await tokenC.waitForDeployment();

        // Mint tokens to users
        const mintAmount = ethers.parseEther("50000");
        await tokenA.mint(user1.address, mintAmount);
        await tokenB.mint(user1.address, mintAmount);
        await tokenC.mint(user1.address, mintAmount);
        
        await tokenA.mint(user2.address, mintAmount);
        await tokenB.mint(user2.address, mintAmount);
        await tokenC.mint(user2.address, mintAmount);

        console.log("✅ Test environment ready");
    });

    describe("Contract Deployment", function () {
        it("Should deploy all contracts successfully", async function () {
            expect(await factory.getAddress()).to.be.properAddress;
            expect(await router.getAddress()).to.be.properAddress;
            expect(await weth.getAddress()).to.be.properAddress;
            expect(await tokenA.getAddress()).to.be.properAddress;
            expect(await tokenB.getAddress()).to.be.properAddress;
            expect(await tokenC.getAddress()).to.be.properAddress;
        });

        it("Should have correct contract configurations", async function () {
            expect(await factory.feeToSetter()).to.equal(deployer.address);
            expect(await factory.allPairsLength()).to.equal(0);
            
            expect(await router.factory()).to.equal(await factory.getAddress());
            expect(await router.WETH()).to.equal(await weth.getAddress());
            
            expect(await weth.name()).to.equal("Wrapped Ether");
            expect(await weth.symbol()).to.equal("WETH");
        });

        it("Should have correct token balances", async function () {
            expect(await tokenA.balanceOf(deployer.address)).to.equal(ethers.parseEther("1000000"));
            expect(await tokenA.balanceOf(user1.address)).to.equal(ethers.parseEther("50000"));
            
            expect(await tokenB.name()).to.equal("Token B");
            expect(await tokenC.symbol()).to.equal("TKC");
        });
    });

    describe("Liquidity Pool Creation", function () {
        let pairAB, pairBC;

        it("Should create TKA-TKB pool with liquidity", async function () {
            const amountA = ethers.parseEther("10000");
            const amountB = ethers.parseEther("5000");

            // Approve tokens
            await tokenA.approve(await router.getAddress(), amountA);
            await tokenB.approve(await router.getAddress(), amountB);

            // Add liquidity
            const tx = await router.addLiquidity(
                await tokenA.getAddress(),
                await tokenB.getAddress(),
                amountA,
                amountB,
                0, 0,
                deployer.address,
                deadline
            );

            const receipt = await tx.wait();
            expect(receipt.status).to.equal(1);

            // Check pair was created
            const pairAddress = await factory.getPair(await tokenA.getAddress(), await tokenB.getAddress());
            expect(pairAddress).to.not.equal(ethers.ZeroAddress);
            expect(await factory.allPairsLength()).to.equal(1);

            pairAB = await ethers.getContractAt("UniswapV2Pair", pairAddress);
            
            // Check reserves
            const reserves = await pairAB.getReserves();
            expect(reserves[0]).to.be.gt(0);
            expect(reserves[1]).to.be.gt(0);

            console.log(`✅ TKA-TKB pool created with reserves: ${ethers.formatEther(reserves[0])}, ${ethers.formatEther(reserves[1])}`);
        });

        it("Should create TKB-TKC pool with liquidity", async function () {
            const amountB = ethers.parseEther("8000");
            const amountC = ethers.parseEther("4000");

            await tokenB.approve(await router.getAddress(), amountB);
            await tokenC.approve(await router.getAddress(), amountC);

            await router.addLiquidity(
                await tokenB.getAddress(),
                await tokenC.getAddress(),
                amountB,
                amountC,
                0, 0,
                deployer.address,
                deadline
            );

            const pairAddress = await factory.getPair(await tokenB.getAddress(), await tokenC.getAddress());
            expect(pairAddress).to.not.equal(ethers.ZeroAddress);
            expect(await factory.allPairsLength()).to.equal(2);

            pairBC = await ethers.getContractAt("UniswapV2Pair", pairAddress);
            const reserves = await pairBC.getReserves();
            expect(reserves[0]).to.be.gt(0);
            expect(reserves[1]).to.be.gt(0);

            console.log(`✅ TKB-TKC pool created with reserves: ${ethers.formatEther(reserves[0])}, ${ethers.formatEther(reserves[1])}`);
        });

        it("Should issue LP tokens to liquidity provider", async function () {
            // Check LP token balances
            const pairABAddress = await factory.getPair(await tokenA.getAddress(), await tokenB.getAddress());
            const pairBCAddress = await factory.getPair(await tokenB.getAddress(), await tokenC.getAddress());
            
            const lpAB = await ethers.getContractAt("UniswapV2Pair", pairABAddress);
            const lpBC = await ethers.getContractAt("UniswapV2Pair", pairBCAddress);

            const balanceAB = await lpAB.balanceOf(deployer.address);
            const balanceBC = await lpBC.balanceOf(deployer.address);

            expect(balanceAB).to.be.gt(0);
            expect(balanceBC).to.be.gt(0);

            console.log(`✅ LP tokens received - TKA-TKB: ${ethers.formatEther(balanceAB)}, TKB-TKC: ${ethers.formatEther(balanceBC)}`);
        });
    });

    describe("Single-Hop Swaps", function () {
        beforeEach(async function () {
            // Set up liquidity first
            await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
            await tokenB.approve(await router.getAddress(), ethers.parseEther("5000"));
            
            await router.addLiquidity(
                await tokenA.getAddress(),
                await tokenB.getAddress(),
                ethers.parseEther("10000"),
                ethers.parseEther("5000"),
                0, 0,
                deployer.address,
                deadline
            );
        });

        it("Should perform TKA -> TKB swap correctly", async function () {
            const amountIn = ethers.parseEther("1000");
            const path = [await tokenA.getAddress(), await tokenB.getAddress()];

            // Check balances before
            const balanceTKABefore = await tokenA.balanceOf(user1.address);
            const balanceTKBBefore = await tokenB.balanceOf(user1.address);

            // Get expected output
            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedOut = amounts[1];

            // Approve and swap
            await tokenA.connect(user1).approve(await router.getAddress(), amountIn);
            
            const tx = await router.connect(user1).swapExactTokensForTokens(
                amountIn,
                expectedOut * 95n / 100n, // 5% slippage
                path,
                user1.address,
                deadline
            );

            await tx.wait();

            // Check balances after
            const balanceTKAAfter = await tokenA.balanceOf(user1.address);
            const balanceTKBAfter = await tokenB.balanceOf(user1.address);

            const tkaSpent = balanceTKABefore - balanceTKAAfter;
            const tkbReceived = balanceTKBAfter - balanceTKBBefore;

            expect(tkaSpent).to.equal(amountIn);
            expect(tkbReceived).to.be.gte(expectedOut * 95n / 100n);

            console.log(`✅ Swapped ${ethers.formatEther(tkaSpent)} TKA for ${ethers.formatEther(tkbReceived)} TKB`);
        });

        it("Should perform TKB -> TKA swap correctly", async function () {
            const amountIn = ethers.parseEther("500");
            const path = [await tokenB.getAddress(), await tokenA.getAddress()];

            const balanceTKBBefore = await tokenB.balanceOf(user1.address);
            const balanceTKABefore = await tokenA.balanceOf(user1.address);

            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedOut = amounts[1];

            await tokenB.connect(user1).approve(await router.getAddress(), amountIn);
            
            await router.connect(user1).swapExactTokensForTokens(
                amountIn,
                expectedOut * 95n / 100n,
                path,
                user1.address,
                deadline
            );

            const balanceTKBAfter = await tokenB.balanceOf(user1.address);
            const balanceTKAAfter = await tokenA.balanceOf(user1.address);

            expect(balanceTKBBefore - balanceTKBAfter).to.equal(amountIn);
            expect(balanceTKAAfter - balanceTKABefore).to.be.gte(expectedOut * 95n / 100n);

            console.log(`✅ Reverse swap successful`);
        });

        it("Should fail with insufficient output amount", async function () {
            const amountIn = ethers.parseEther("1000");
            const path = [await tokenA.getAddress(), await tokenB.getAddress()];

            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedOut = amounts[1];

            await tokenA.connect(user1).approve(await router.getAddress(), amountIn);

            // Set unrealistic minimum output (higher than possible)
            await expect(
                router.connect(user1).swapExactTokensForTokens(
                    amountIn,
                    expectedOut * 2n, // 200% of expected (impossible)
                    path,
                    user1.address,
                    deadline
                )
            ).to.be.revertedWith("UniswapV2Router: INSUFFICIENT_OUTPUT_AMOUNT");
        });
    });

    describe("Multi-Hop Swaps", function () {
        beforeEach(async function () {
            // Set up both pools
            await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
            await tokenB.approve(await router.getAddress(), ethers.parseEther("15000"));
            await tokenC.approve(await router.getAddress(), ethers.parseEther("4000"));

            // Create TKA-TKB pool
            await router.addLiquidity(
                await tokenA.getAddress(),
                await tokenB.getAddress(),
                ethers.parseEther("10000"),
                ethers.parseEther("5000"),
                0, 0,
                deployer.address,
                deadline
            );

            // Create TKB-TKC pool  
            await router.addLiquidity(
                await tokenB.getAddress(),
                await tokenC.getAddress(),
                ethers.parseEther("8000"),
                ethers.parseEther("4000"),
                0, 0,
                deployer.address,
                deadline
            );
        });

        it("Should perform multi-hop swap TKA -> TKB -> TKC", async function () {
            const amountIn = ethers.parseEther("1000");
            const path = [
                await tokenA.getAddress(),
                await tokenB.getAddress(), 
                await tokenC.getAddress()
            ];

            // Check initial balances
            const balanceTKABefore = await tokenA.balanceOf(user2.address);
            const balanceTKBBefore = await tokenB.balanceOf(user2.address);
            const balanceTKCBefore = await tokenC.balanceOf(user2.address);

            // Get expected amounts for each hop
            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedTKB = amounts[1];
            const expectedTKC = amounts[2];

            console.log(`Expected route: ${ethers.formatEther(amounts[0])} TKA -> ${ethers.formatEther(amounts[1])} TKB -> ${ethers.formatEther(amounts[2])} TKC`);

            // Approve and execute multi-hop swap
            await tokenA.connect(user2).approve(await router.getAddress(), amountIn);
            
            const tx = await router.connect(user2).swapExactTokensForTokens(
                amountIn,
                expectedTKC * 95n / 100n, // 5% slippage on final output
                path,
                user2.address,
                deadline
            );

            await tx.wait();

            // Check final balances
            const balanceTKAAfter = await tokenA.balanceOf(user2.address);
            const balanceTKBAfter = await tokenB.balanceOf(user2.address);
            const balanceTKCAfter = await tokenC.balanceOf(user2.address);

            const tkaSpent = balanceTKABefore - balanceTKAAfter;
            const tkbNetChange = balanceTKBAfter - balanceTKBBefore;
            const tkcReceived = balanceTKCAfter - balanceTKCBefore;

            // Verify swap results
            expect(tkaSpent).to.equal(amountIn);
            expect(tkbNetChange).to.equal(0); // TKB should net to 0 (intermediate token)
            expect(tkcReceived).to.be.gte(expectedTKC * 95n / 100n);
            expect(tkcReceived).to.be.gt(0);

            console.log(`✅ Multi-hop swap: ${ethers.formatEther(tkaSpent)} TKA -> ${ethers.formatEther(tkcReceived)} TKC`);
            console.log(`   TKB net change: ${ethers.formatEther(tkbNetChange)} (should be 0)`);
        });

        it("Should perform reverse multi-hop swap TKC -> TKB -> TKA", async function () {
            const amountIn = ethers.parseEther("500");
            const path = [
                await tokenC.getAddress(),
                await tokenB.getAddress(),
                await tokenA.getAddress()
            ];

            const balanceTKCBefore = await tokenC.balanceOf(user2.address);
            const balanceTKABefore = await tokenA.balanceOf(user2.address);

            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedTKA = amounts[2];

            await tokenC.connect(user2).approve(await router.getAddress(), amountIn);
            
            await router.connect(user2).swapExactTokensForTokens(
                amountIn,
                expectedTKA * 95n / 100n,
                path,
                user2.address,
                deadline
            );

            const balanceTKCAfter = await tokenC.balanceOf(user2.address);
            const balanceTKAAfter = await tokenA.balanceOf(user2.address);

            expect(balanceTKCBefore - balanceTKCAfter).to.equal(amountIn);
            expect(balanceTKAAfter - balanceTKABefore).to.be.gte(expectedTKA * 95n / 100n);

            console.log(`✅ Reverse multi-hop swap successful`);
        });

        it("Should handle 3-hop swap with intermediate token balance check", async function () {
            const amountIn = ethers.parseEther("2000");
            const path = [
                await tokenA.getAddress(),
                await tokenB.getAddress(), 
                await tokenC.getAddress()
            ];

            // Track intermediate TKB balance throughout the swap
            const initialTKB = await tokenB.balanceOf(user2.address);
            
            await tokenA.connect(user2).approve(await router.getAddress(), amountIn);
            
            // Execute swap
            await router.connect(user2).swapExactTokensForTokens(
                amountIn,
                0, // Accept any amount for this test
                path,
                user2.address,
                deadline
            );

            const finalTKB = await tokenB.balanceOf(user2.address);
            
            // The intermediate token (TKB) balance should remain exactly the same
            expect(finalTKB).to.equal(initialTKB);
            
            console.log(`✅ Intermediate token balance preserved: ${ethers.formatEther(initialTKB)} TKB`);
        });

        it("Should fail multi-hop swap with insufficient liquidity", async function () {
            const amountIn = ethers.parseEther("50000"); // Very large amount
            const path = [
                await tokenA.getAddress(),
                await tokenB.getAddress(),
                await tokenC.getAddress()
            ];

            await tokenA.connect(user2).approve(await router.getAddress(), amountIn);

            await expect(
                router.connect(user2).swapExactTokensForTokens(
                    amountIn,
                    0,
                    path,
                    user2.address,
                    deadline
                )
            ).to.be.revertedWith("UniswapV2: INSUFFICIENT_LIQUIDITY");
        });
    });

    describe("Price Impact and Slippage", function () {
        beforeEach(async function () {
            // Create pool with specific ratio for testing
            await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
            await tokenB.approve(await router.getAddress(), ethers.parseEther("10000"));

            await router.addLiquidity(
                await tokenA.getAddress(),
                await tokenB.getAddress(),
                ethers.parseEther("10000"),
                ethers.parseEther("10000"), // 1:1 ratio
                0, 0,
                deployer.address,
                deadline
            );
        });

        it("Should show price impact on large swaps", async function () {
            const smallSwap = ethers.parseEther("100");
            const largeSwap = ethers.parseEther("2000");
            const path = [await tokenA.getAddress(), await tokenB.getAddress()];

            // Small swap
            const smallAmounts = await router.getAmountsOut(smallSwap, path);
            const smallRate = Number(ethers.formatEther(smallAmounts[1])) / Number(ethers.formatEther(smallAmounts[0]));

            // Large swap  
            const largeAmounts = await router.getAmountsOut(largeSwap, path);
            const largeRate = Number(ethers.formatEther(largeAmounts[1])) / Number(ethers.formatEther(largeAmounts[0]));

            // Large swap should have worse rate due to price impact
            expect(largeRate).to.be.lt(smallRate);

            const priceImpact = ((smallRate - largeRate) / smallRate) * 100;
            console.log(`✅ Price impact: ${priceImpact.toFixed(2)}% (small: ${smallRate.toFixed(4)}, large: ${largeRate.toFixed(4)})`);
            
            expect(priceImpact).to.be.gt(0);
        });

        it("Should respect slippage tolerance", async function () {
            const amountIn = ethers.parseEther("1000");
            const path = [await tokenA.getAddress(), await tokenB.getAddress()];

            const amounts = await router.getAmountsOut(amountIn, path);
            const expectedOut = amounts[1];

            await tokenA.connect(user1).approve
            });

        // --- Bổ sung test nâng cao ---
        describe("Fee and Events", function () {
            it("Should charge correct swap fee", async function () {
                // Uniswap V2 fee is 0.3%
                await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
                await tokenB.approve(await router.getAddress(), ethers.parseEther("10000"));
                await router.addLiquidity(
                    await tokenA.getAddress(),
                    await tokenB.getAddress(),
                    ethers.parseEther("10000"),
                    ethers.parseEther("10000"),
                    0, 0,
                    deployer.address,
                    deadline
                );
                const amountIn = ethers.parseEther("1000");
                const path = [await tokenA.getAddress(), await tokenB.getAddress()];
                await tokenA.connect(user1).approve(await router.getAddress(), amountIn);
                const amounts = await router.getAmountsOut(amountIn, path);
                const expectedOut = amounts[1];
                const tx = await router.connect(user1).swapExactTokensForTokens(
                    amountIn,
                    expectedOut * 95n / 100n,
                    path,
                    user1.address,
                    deadline
                );
                const receipt = await tx.wait();
                expect(receipt.status).to.equal(1);
                // Kiểm tra fee: số token nhận được phải nhỏ hơn số lượng lý thuyết do bị trừ fee
                const balanceTKBAfter = await tokenB.balanceOf(user1.address);
                expect(balanceTKBAfter).to.be.lt(ethers.parseEther("50000") + expectedOut);
            });

            it("Should emit Swap event", async function () {
                await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
                await tokenB.approve(await router.getAddress(), ethers.parseEther("10000"));
                await router.addLiquidity(
                    await tokenA.getAddress(),
                    await tokenB.getAddress(),
                    ethers.parseEther("10000"),
                    ethers.parseEther("10000"),
                    0, 0,
                    deployer.address,
                    deadline
                );
                const amountIn = ethers.parseEther("1000");
                const path = [await tokenA.getAddress(), await tokenB.getAddress()];
                await tokenA.connect(user1).approve(await router.getAddress(), amountIn);
                await expect(
                    router.connect(user1).swapExactTokensForTokens(
                        amountIn,
                        0,
                        path,
                        user1.address,
                        deadline
                    )
                ).to.emit(
                    await ethers.getContractAt("UniswapV2Pair", await factory.getPair(path[0], path[1]))
                , "Swap");
            });
        });

        describe("Edge Cases", function () {
            it("Should revert if deadline passed", async function () {
                await tokenA.approve(await router.getAddress(), ethers.parseEther("10000"));
                await tokenB.approve(await router.getAddress(), ethers.parseEther("10000"));
                await router.addLiquidity(
                    await tokenA.getAddress(),
                    await tokenB.getAddress(),
                    ethers.parseEther("10000"),
                    ethers.parseEther("10000"),
                    0, 0,
                    deployer.address,
                    deadline
                );
                const amountIn = ethers.parseEther("1000");
                const path = [await tokenA.getAddress(), await tokenB.getAddress()];
                await tokenA.connect(user1).approve(await router.getAddress(), amountIn);
                const pastDeadline = Math.floor(Date.now() / 1000) - 10;
                await expect(
                    router.connect(user1).swapExactTokensForTokens(
                        amountIn,
                        0,
                        path,
                        user1.address,
                        pastDeadline
                    )
                ).to.be.revertedWith("UniswapV2Router: EXPIRED");
            });
        });
    });
});