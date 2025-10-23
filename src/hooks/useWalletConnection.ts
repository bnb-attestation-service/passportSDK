import { useCallback, useEffect, useState } from 'react';
import { NETWORKS } from '../constants/networks';
import { useNetworkSwitch, EnvType, WalletProvider } from './useNetworkSwitch';

// Re-export EnvType and WalletProvider
export type { EnvType, WalletProvider };

declare global {
    interface Window {
        okxwallet?: WalletProvider;
        bitkeep?: WalletProvider;
    }
}


export function useWalletConnection(env: EnvType = 'testnet') {
    const [account, setAccount] = useState<string | null>(null);
    const [currentNetwork, setCurrentNetwork] = useState<string>('');
    const [isCorrectNetwork, setIsCorrectNetwork] = useState(false);
    const { switchToNetwork } = useNetworkSwitch();
    const [provider, setProvider] = useState<WalletProvider | null>(null);

    const getInjectedProvider = useCallback((): WalletProvider | null => {
        if (window.ethereum?.isMetaMask) {
            console.log('Detected MetaMask provider.');
            return window.ethereum;
        }
        if (window.okxwallet) {
            console.log('Detected OKX Wallet provider.');
            return window.okxwallet;
        }
        if (window.bitkeep) {
            console.log('Detected BitKeep provider.');
            return window.bitkeep;
        }
        if (window.ethereum?.isBitgetWallet) {
            console.log('Detected Bitget Wallet provider.');
            return window.ethereum;
        }
        if (window.ethereum?.isTokenPocket) {
            console.log('Detected TokenPocket provider.');
            return window.ethereum;
        }
        if (window.ethereum) {
            console.log('Detected generic Ethereum provider.');
            return window.ethereum;
        }
        console.log('No injected provider found.');
        return null;
    }, []);

    const connect = useCallback(async (): Promise<string> => {
        console.log('Attempting to connect wallet...');
        const currentInjectedProvider = getInjectedProvider();
        if (!currentInjectedProvider) {
            console.error('No provider found, throwing error.');
            throw new Error('Please install a wallet extension like MetaMask, OKX, Bitget, TokenPocket, etc.');
        }

        try {
            // Request accounts first
            const accounts = await currentInjectedProvider.request({method: 'eth_requestAccounts'});
            
            if (!accounts?.length) {
                console.error('No account found after requesting accounts.');
                throw new Error('No account found in your wallet. Please create or import an account.');
            }

            // Set account and provider
            setAccount(accounts[0]);
            setProvider(currentInjectedProvider);

            // Check and switch network
            const chainId = await currentInjectedProvider.request({ method: 'eth_chainId' });
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const connectedNetworkName = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            if (connectedNetworkName !== env) {
                console.log(`Switching from ${connectedNetworkName} to ${env} network`);
                await switchToNetwork(currentInjectedProvider, env);
            }

            return accounts[0];
        } catch (err: any) {
            console.error('Wallet connection error:', err);
            if (err.code === 4001) {
                throw new Error('User rejected wallet connection or wallet has no account. Please unlock your wallet and ensure you have at least one account.');
            }
            throw err;
        }
    }, [env, getInjectedProvider, switchToNetwork]);

    // Listen for account and chain changes
    useEffect(() => {
        const currentInjectedProvider = getInjectedProvider();
        if (!currentInjectedProvider) return;

        const handleAccountsChanged = (accounts: string[]) => {
            console.log('Accounts changed:', accounts);
            const newAccount = accounts[0] || null;
            setAccount(newAccount);
        };

        const handleChainChanged = (chainId: string) => {
            console.log('Chain changed:', chainId);
            const isMainnet = chainId === NETWORKS.mainnet.chainId;
            const isTestnet = chainId === NETWORKS.testnet.chainId;
            const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
            
            setCurrentNetwork(newNetwork);
            setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
        };

        const handleDisconnect = (error: any) => {
            console.log('Disconnected:', error);
            setAccount(null);
            setProvider(null);
            setCurrentNetwork('');
            setIsCorrectNetwork(false);
        };

        // Get initial account and chain
        if (!account) {
            console.log('Fetching initial account and chain.');
            Promise.all([
                currentInjectedProvider.request({method: 'eth_accounts'}),
                currentInjectedProvider.request({method: 'eth_chainId'})
            ]).then(([accounts, chainId]: [string[], string]) => {
                if (accounts?.length > 0) {
                    setAccount(accounts[0]);
                    console.log('Initial account set:', accounts[0]);
                    setProvider(currentInjectedProvider);
                }
                
                const isMainnet = chainId === NETWORKS.mainnet.chainId;
                const isTestnet = chainId === NETWORKS.testnet.chainId;
                const newNetwork = isMainnet ? 'mainnet' : isTestnet ? 'testnet' : 'unknown';
                
                setCurrentNetwork(newNetwork);
                setIsCorrectNetwork(env === 'mainnet' ? isMainnet : isTestnet);
                console.log('Initial network set:', newNetwork);
            }).catch(console.error);
        }

        currentInjectedProvider.on('accountsChanged', handleAccountsChanged);
        currentInjectedProvider.on('chainChanged', handleChainChanged);
        currentInjectedProvider.on('disconnect', handleDisconnect);

        return () => {
            currentInjectedProvider.removeListener('accountsChanged', handleAccountsChanged);
            currentInjectedProvider.removeListener('chainChanged', handleChainChanged);
            currentInjectedProvider.removeListener('disconnect', handleDisconnect);
        };
    }, [account, env, getInjectedProvider]);

    return {
        provider,
        account,
        currentNetwork,
        isCorrectNetwork,
        connect,
        isConnected: !!account,
        switchToNetwork
    };
} 