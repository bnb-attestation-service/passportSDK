import { useCallback } from 'react';
import Web3 from 'web3';
import { BrowserProvider } from 'ethers';
import { NETWORKS } from '../constants/networks';

/**
 * Environment type for network configuration
 */
export type EnvType = 'mainnet' | 'testnet';

interface WalletProvider {
    isMetaMask?: boolean;
    isBitgetWallet?: boolean;
    isTokenPocket?: boolean;
    request: (args: { method: string; params?: any[] }) => Promise<any>;
    on: (event: string, callback: (...args: any[]) => void) => void;
    removeListener: (event: string, callback: (...args: any[]) => void) => void;
}

export function useNetworkSwitch() {
    const switchToNetwork = useCallback(async (provider: WalletProvider, env: EnvType): Promise<void> => {
        const networkConfig = NETWORKS[env];
        
        try {
            // First try to switch to the network
            try {
                await provider.request({
                    method: 'wallet_switchEthereumChain',
                    params: [{ chainId: networkConfig.chainId }]
                });
                return;
            } catch (switchError: any) {
                // If the network is not added to the wallet
                if (switchError.code === 4902) {
                    // Try to add the network
                    try {
                        await provider.request({
                            method: 'wallet_addEthereumChain',
                            params: [networkConfig]
                        });
                        return;
                    } catch (addError: any) {
                        console.error(`Failed to add ${env} network:`, addError);
                        throw new Error(`Failed to add ${env} network. Please add it manually in your wallet.`);
                    }
                }
                
                // If user rejected the request
                if (switchError.code === 4001) {
                    throw new Error('User rejected the network switch request.');
                }
                
                throw switchError;
            }
        } catch (error: any) {
            console.error('Network switch failed:', error);
            
            if (error.code === 4001) {
                throw new Error('User rejected the network switch request.');
            } else if (error.code === 4902) {
                throw new Error(`Please add ${env} network to your wallet manually.`);
            } else if (error.code === -32002) {
                throw new Error('Network switch request already pending. Please check your wallet.');
            } else {
                throw new Error(`Failed to switch network: ${error.message || 'Unknown error'}`);
            }
        }
    }, []);

    const switchNetworkWithEthers = useCallback(async (provider: WalletProvider, env: EnvType): Promise<void> => {
        const networkConfig = NETWORKS[env];
        const ethersProvider = new BrowserProvider(provider);
        
        try {
            // Get current network
            const network = await ethersProvider.getNetwork();
            const targetChainId = BigInt(parseInt(networkConfig.chainId, 16));
            
            // If already on the correct network, return
            if (network.chainId === targetChainId) {
                return;
            }
            
            // Try to switch network
            await provider.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: networkConfig.chainId }]
            });
            
            // Verify the switch was successful
            const newNetwork = await ethersProvider.getNetwork();
            if (newNetwork.chainId !== targetChainId) {
                throw new Error('Network switch verification failed');
            }
        } catch (error: any) {
            if (error.code === 4902) {
                // Network not added, try to add it
                await provider.request({
                    method: 'wallet_addEthereumChain',
                    params: [networkConfig]
                });
                
                // Verify the network was added
                const newNetwork = await ethersProvider.getNetwork();
                if (newNetwork.chainId !== BigInt(parseInt(networkConfig.chainId, 16))) {
                    throw new Error('Network addition verification failed');
                }
            } else {
                throw error;
            }
        }
    }, []);

    const switchNetworkWithRPC = useCallback(async (provider: WalletProvider, env: EnvType): Promise<void> => {
        const networkConfig = NETWORKS[env];
        const web3 = new Web3(provider as any);
        
        try {
            // Get current chain ID
            const currentChainId = BigInt(await web3.eth.getChainId());
            const targetChainId = BigInt(parseInt(networkConfig.chainId, 16));
            
            // If already on the correct network, return
            if (currentChainId === targetChainId) {
                return;
            }
            
            // Try to switch network
            await provider.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: networkConfig.chainId }]
            });
            
            // Verify the switch was successful
            const newChainId = BigInt(await web3.eth.getChainId());
            if (newChainId !== targetChainId) {
                throw new Error('Network switch verification failed');
            }
        } catch (error: any) {
            if (error.code === 4902) {
                // Network not added, try to add it
                await provider.request({
                    method: 'wallet_addEthereumChain',
                    params: [networkConfig]
                });
                
                // Verify the network was added
                const newChainId = BigInt(await web3.eth.getChainId());
                if (newChainId !== BigInt(parseInt(networkConfig.chainId, 16))) {
                    throw new Error('Network addition verification failed');
                }
            } else {
                throw error;
            }
        }
    }, []);

    return {
        switchToNetwork,
        switchNetworkWithEthers,
        switchNetworkWithRPC
    };
} 