import { useCallback, useEffect, useState } from 'react';
import Web3 from 'web3';
import { NETWORKS } from '../constants/networks';
import { useNetworkSwitch, EnvType } from './useNetworkSwitch';

interface WalletProvider {
    isMetaMask?: boolean;
    isBitgetWallet?: boolean;
    isTokenPocket?: boolean;
    request: (args: { method: string; params?: any[] }) => Promise<any>;
    on: (event: string, callback: (...args: any[]) => void) => void;
    removeListener: (event: string, callback: (...args: any[]) => void) => void;
}

// Re-export EnvType
export type { EnvType };

export function useWalletConnection(env: EnvType = 'testnet') {
    const [web3, setWeb3] = useState<Web3 | null>(null);
    const [account, setAccount] = useState<string | null>(null);
    const [currentNetwork, setCurrentNetwork] = useState<string>('');
    const [isCorrectNetwork, setIsCorrectNetwork] = useState(false);
    const { switchToNetwork } = useNetworkSwitch();

    const getInjectedProvider = useCallback((): WalletProvider | null => {
        if (window.ethereum?.isMetaMask) return window.ethereum;
        if (window.okxwallet) return window.okxwallet;
        if (window.bitkeep) return window.bitkeep;
        if (window.ethereum?.isBitgetWallet) return window.ethereum;
        if (window.ethereum?.isTokenPocket) return window.ethereum;
        if (window.ethereum) return window.ethereum;
        return null;
    }, []);

    const connect = useCallback(async (): Promise<string> => {
        const provider = getInjectedProvider();
        if (!provider) {
            throw new Error('Please install a wallet extension like MetaMask, OKX, Bitget, TokenPocket, etc.');
        }

        try {
            // Request accounts first
            const accounts = await provider.request({method: 'eth_requestAccounts'});
            
            if (!accounts?.length) {
                throw new Error('No account found in your wallet. Please create or import an account.');
            }

            // Set account
            setAccount(accounts[0]);
            if (!web3 || web3.currentProvider !== provider) {
                setWeb3(new Web3(provider));
            }

            // Check and switch network
            const chainId = await provider.request({ method: 'eth_chainId' });
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const currentNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            if (currentNetwork !== env) {
                console.log(`Switching from ${currentNetwork} to ${env} network`);
                await switchToNetwork(provider, env);
            }

            return accounts[0];
        } catch (err: any) {
            console.error('Wallet connection error:', err);
            if (err.code === 4001) {
                throw new Error('User rejected wallet connection or wallet has no account. Please unlock your wallet and ensure you have at least one account.');
            }
            throw err;
        }
    }, [web3, env, getInjectedProvider, switchToNetwork]);

    // Listen for account and chain changes
    useEffect(() => {
        const provider = getInjectedProvider();
        if (!provider) return;

        const handleAccountsChanged = (accounts: string[]) => {
            console.log('Accounts changed:', accounts);
            const newAccount = accounts[0] || null;
            setAccount(newAccount);
            
            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleChainChanged = (chainId: string) => {
            console.log('Chain changed:', chainId);
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            setCurrentNetwork(newNetwork);
            setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
            
            const currentProvider = getInjectedProvider();
            if (currentProvider) setWeb3(new Web3(currentProvider));
        };

        const handleDisconnect = (error: any) => {
            console.log('Disconnected:', error);
            setAccount(null);
            setWeb3(null);
            setCurrentNetwork('');
            setIsCorrectNetwork(false);
        };

        // Get initial account and chain
        if (!account) {
            Promise.all([
                provider.request({method: 'eth_accounts'}),
                provider.request({method: 'eth_chainId'})
            ]).then(([accounts, chainId]: [string[], string]) => {
                if (accounts?.length > 0) {
                    setAccount(accounts[0]);
                }
                
                const isMainnet = chainId === NETWORKS.mainnet.chainId;
                const isTestnet = chainId === NETWORKS.testnet.chainId;
                const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
                
                setCurrentNetwork(newNetwork);
                setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
            }).catch(console.error);
        }

        provider.on('accountsChanged', handleAccountsChanged);
        provider.on('chainChanged', handleChainChanged);
        provider.on('disconnect', handleDisconnect);

        return () => {
            provider.removeListener('accountsChanged', handleAccountsChanged);
            provider.removeListener('chainChanged', handleChainChanged);
            provider.removeListener('disconnect', handleDisconnect);
        };
    }, [web3, account, env, getInjectedProvider]);

    return {
        web3,
        account,
        currentNetwork,
        isCorrectNetwork,
        connect,
        isConnected: !!account
    };
} 