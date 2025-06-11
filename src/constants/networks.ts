/**
 * Network configuration for different environments
 */
/**
 * Network configuration
 */
export const NETWORKS = {
    mainnet: {
        chainId: '0x38', // 56 in hex
        chainName: 'BNB Smart Chain',
        nativeCurrency: {
            name: 'BNB',
            symbol: 'BNB',
            decimals: 18
        },
        rpcUrls: ['https://bsc-dataseed.binance.org/'],
        blockExplorerUrls: ['https://bscscan.com/']
    },
    testnet: {
        chainId: '0x61', // 97 in hex
        chainName: 'BNB Smart Chain Testnet',
        nativeCurrency: {
            name: 'BNB',
            symbol: 'BNB',
            decimals: 18
        },
        rpcUrls: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'],
        blockExplorerUrls: ['https://testnet.bscscan.com']
    }
} as const;

/**
 * Network configuration type
 */
export type NetworkConfig = typeof NETWORKS[keyof typeof NETWORKS]; 