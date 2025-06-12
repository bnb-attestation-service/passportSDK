import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useWalletConnection, EnvType } from './useWalletConnection';
import funcABI from '../abi/func_abi.json';

/**
 * Contract addresses for different environments
 */
const CONTRACT_ADDRESSES = {
    mainnet: '0x97F0Ed637276907dcecbE49Bf08464Bdc7E46734', // 主网合约地址
    testnet: '0x63e7C33db44F3a14d27fd3E42B88FD8Cf6a5c953'  // 测试网合约地址
} as const;

/**
 * Interface for attestation record
 */
interface AttestationRecord {
    attestation_id: string;
    proof_hash: string;
    timestamp: number;
    _type: number;
}

/**
 * Interface for the hook's props
 */
interface UseAttestationQueriesProps {
    env?: EnvType;
}

/**
 * Interface for the hook's return value
 */
interface UseAttestationQueriesReturn {
    // Query methods
    getUserAttestedSchemas: (user: string) => Promise<string[]>;
    getUserAttestedSchemasInGivenSchemaSet: (user: string, schemas: string[]) => Promise<string[]>;
    getUserLastAttestationRecord: (user: string, schemaId: string) => Promise<[AttestationRecord, boolean]>;
    userFinishedAllAttestation: (user: string, schemas: string[]) => Promise<boolean>;
    userFinishedAllAttestationsAfter: (user: string, schemas: string[], timestamp: number) => Promise<boolean>;
    userFinishedOneOfAttestation: (user: string, schemas: string[]) => Promise<boolean>;
    userFinishedOneOfAttestationAfter: (user: string, schemas: string[], timestamp: number) => Promise<boolean>;

    // Network methods
    switchNetwork: (network: EnvType) => Promise<void>;
    currentNetwork: string;
    isCorrectNetwork: boolean;

    // State
    isLoading: boolean;
    error: Error | null;
    account: string | null;
    isConnected: boolean;
    connect: () => Promise<string>;
}

/**
 * Hook for interacting with attestation contract queries
 * @param props - The hook's configuration
 * @returns Object containing query methods and state
 */
export function useAttestationQueries({
                                          env = 'testnet',
                                      }: UseAttestationQueriesProps): UseAttestationQueriesReturn {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const {
        provider,
        account,
        currentNetwork,
        isCorrectNetwork,
        connect,
        isConnected,
        switchToNetwork
    } = useWalletConnection(env);

    // Create contract instance
    const getContract = useCallback(() => {
        if (!provider) throw new Error('Ethers provider not initialized');
        const ethersProvider = new ethers.BrowserProvider(provider as any);
        return new ethers.Contract(CONTRACT_ADDRESSES[env], funcABI, ethersProvider);
    }, [provider, env]);

    /**
     * Get all attested schemas for a user
     */
    const getUserAttestedSchemas = useCallback(async (user: string): Promise<string[]> => {
        try {
            setIsLoading(true);
            setError(null);

            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const schemas = await contract.get_user_attested_schemas(user);
            return schemas;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get attested schemas'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Get attested schemas for a user within a given schema set
     */
    const getUserAttestedSchemasInGivenSchemaSet = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<string[]> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const result = await contract.get_user_attested_schemas_in_given_schema_set(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get attested schemas in set'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Get the last attestation record for a user and schema
     */
    const getUserLastAttestationRecord = useCallback(async (
        user: string,
        schemaId: string
    ): Promise<[AttestationRecord, boolean]> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const [record, exists] = await contract.get_user_last_attestation_record(user, schemaId);
            return [record, exists];
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to get last attestation record'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Check if user has completed all attestations
     */
    const userFinishedAllAttestation = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const result = await contract.user_finished_all_attestation(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Check if user has completed all attestations after a specific timestamp
     */
    const userFinishedAllAttestationsAfter = useCallback(async (
        user: string,
        schemas: string[],
        timestamp: number
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const result = await contract.user_finished_all_attestations_after(user, schemas, timestamp);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion after timestamp'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Check if user has completed at least one attestation
     */
    const userFinishedOneOfAttestation = useCallback(async (
        user: string,
        schemas: string[]
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const result = await contract.user_finished_one_of_attestation(user, schemas);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    /**
     * Check if user has completed at least one attestation after a specific timestamp
     */
    const userFinishedOneOfAttestationAfter = useCallback(async (
        user: string,
        schemas: string[],
        timestamp: number
    ): Promise<boolean> => {
        try {
            setIsLoading(true);
            setError(null);
            // Ensure wallet is connected before proceeding
            if (!account) {
                await connect();
                if (!account) {
                    throw new Error('Wallet not connected. Please connect your wallet to query data.');
                }
            }
            if (!ethers.isAddress(user)) {
                throw new Error('Invalid user address format. Please provide a valid Ethereum address.');
            }
            const contract = getContract();
            const result = await contract.user_finished_one_of_attestation_after(user, schemas, timestamp);
            return result;
        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to check attestation completion after timestamp'));
            throw err;
        } finally {
            setIsLoading(false);
        }
    }, [getContract, account, connect]);

    return {
        getUserAttestedSchemas,
        getUserAttestedSchemasInGivenSchemaSet,
        getUserLastAttestationRecord,
        userFinishedAllAttestation,
        userFinishedAllAttestationsAfter,
        userFinishedOneOfAttestation,
        userFinishedOneOfAttestationAfter,
        switchNetwork: async (network: EnvType) => {
            if (!provider) {
                throw new Error('Wallet provider not initialized. Cannot switch network.');
            }
            await switchToNetwork(provider, network);
        },
        currentNetwork,
        isCorrectNetwork,
        isLoading,
        error,
        account,
        isConnected,
        connect
    };
} 