import { useCallback } from 'react';
import { BrowserProvider } from 'ethers';
import { NETWORKS } from '../constants/networks';

/**
 * Environment type for network configuration
 */
export type EnvType = 'mainnet' | 'testnet';

export interface WalletProvider {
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
        const ethersProvider = new BrowserProvider(provider as any);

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
                try {
                    await provider.request({
                        method: 'wallet_addEthereumChain',
                        params: [networkConfig]
                    });
                } catch (addError: any) {
                    console.error(`Failed to add ${env} network:`, addError);
                    throw new Error(`Failed to add ${env} network. Please add it manually in your wallet.`);
                }
                
                // Verify the network was added
                const newNetwork = await ethersProvider.getNetwork();
                if (newNetwork.chainId !== BigInt(parseInt(networkConfig.chainId, 16))) {
                    throw new Error('Network addition verification failed');
                }
            } else if (error.code === 4001) {
                throw new Error('User rejected the network switch request.');
            } else if (error.code === -32002) {
                throw new Error('Network switch request already pending. Please check your wallet.');
            } else {
                throw new Error(`Failed to switch network: ${error.message || 'Unknown error'}`);
            }
        }
    }, []);

    return {
        switchToNetwork
    };
} 