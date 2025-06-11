import { Contract } from 'ethers';

/**
 * Error type enumeration
 * @typedef {'transaction' | 'contract' | 'passport' | 'mint' | 'invite'} ErrorType
 */
export type ErrorType = 'transaction' | 'contract' | 'passport' | 'mint' | 'invite';

/**
 * Error code interface definition
 * @interface ErrorCode
 * @property {string} code - Error code
 * @property {string} message - Error message
 * @property {ErrorType} type - Error type
 */
export interface ErrorCode {
    code: string;
    message: string;
    type: ErrorType;
}

/**
 * Error code mapping table
 * Includes transaction errors, contract errors, passport contract specific errors,
 * minting errors, and invite code related errors
 * @type {Record<string, ErrorCode>}
 */
export const ERROR_CODES: Record<string, ErrorCode> = {
    // Transaction Errors
    '4001': { code: '4001', message: 'User rejected the transaction', type: 'transaction' },
    '-32603': { code: '-32603', message: 'Internal JSON-RPC error', type: 'transaction' },
    '-32000': { code: '-32000', message: 'Invalid input', type: 'transaction' },
    '-32001': { code: '-32001', message: 'Resource not found', type: 'transaction' },
    '-32002': { code: '-32002', message: 'Resource unavailable', type: 'transaction' },
    '-32003': { code: '-32003', message: 'Transaction rejected', type: 'transaction' },
    '-32004': { code: '-32004', message: 'Method not supported', type: 'transaction' },
    '-32005': { code: '-32005', message: 'Limit exceeded', type: 'transaction' },
    
    // Smart Contract Errors
    '0x08c379a0': { code: '0x08c379a0', message: 'Function call reverted', type: 'contract' },
    '0x4e487b71': { code: '0x4e487b71', message: 'Arithmetic operation underflow/overflow', type: 'contract' },
    '0x4e487b72': { code: '0x4e487b72', message: 'Division by zero', type: 'contract' },
    '0x4e487b73': { code: '0x4e487b73', message: 'Enum conversion out of bounds', type: 'contract' },
    '0x4e487b74': { code: '0x4e487b74', message: 'Array index out of bounds', type: 'contract' },
    '0x4e487b75': { code: '0x4e487b75', message: 'Array length mismatch', type: 'contract' },
    '0x4e487b76': { code: '0x4e487b76', message: 'String length mismatch', type: 'contract' },
    
    // Passport Contract Specific Errors
    '0x356680b7': { code: '0x356680b7', message: 'Invalid signature or attestation data', type: 'passport' },
    '0x356680b8': { code: '0x356680b8', message: 'Attestation already exists', type: 'passport' },
    '0x356680b9': { code: '0x356680b9', message: 'Invalid attestation type', type: 'passport' },
    '0x356680ba': { code: '0x356680ba', message: 'Insufficient balance', type: 'passport' },
    '0x356680bb': { code: '0x356680bb', message: 'Invalid invite code', type: 'passport' },
    '0x356680bc': { code: '0x356680bc', message: 'Attestation expired', type: 'passport' },
    '0x356680bd': { code: '0x356680bd', message: 'Invalid attestation status', type: 'passport' },
    '0x356680be': { code: '0x356680be', message: 'Attestation not found', type: 'passport' },
    '0x356680bf': { code: '0x356680bf', message: 'Invalid attestation owner', type: 'passport' },
    '0x356680c0': { code: '0x356680c0', message: 'Invalid attestation data format', type: 'passport' },
    
    // Passport Mint Specific Errors
    '0x356680d1': { code: '0x356680d1', message: 'Invalid mint fee', type: 'mint' },
    '0x356680d2': { code: '0x356680d2', message: 'Invalid mint type', type: 'mint' },
    '0x356680d3': { code: '0x356680d3', message: 'Mint quota exceeded', type: 'mint' },
    '0x356680d4': { code: '0x356680d4', message: 'Invalid mint data', type: 'mint' },
    '0x356680d5': { code: '0x356680d5', message: 'Mint not allowed', type: 'mint' },
    
    // Invite Code Related Errors
    '0x356680e1': { code: '0x356680e1', message: 'Invalid invite code format', type: 'invite' },
    '0x356680e2': { code: '0x356680e2', message: 'Invite code expired', type: 'invite' },
    '0x356680e3': { code: '0x356680e3', message: 'Invite code already used', type: 'invite' },
    '0x356680e4': { code: '0x356680e4', message: 'Invalid invite code owner', type: 'invite' },
    '0x356680e5': { code: '0x356680e5', message: 'Invite code quota exceeded', type: 'invite' },

    // Custom Contract Errors
    '0x4c6cd766': { code: '0x4c6cd766', message: 'Invalid attestation request or signature', type: 'contract' },
};

/**
 * Parse contract error
 * Checks in order: user rejection, contract error, predefined error codes, original error message
 * 
 * @param {any} error - Error object
 * @param {Contract} [contract] - ethers.js contract instance for parsing contract errors
 * @returns {Promise<string>} Formatted error message
 * 
 * @example
 * try {
 *   await contract.someFunction();
 * } catch (error) {
 *   const message = await parseContractError(error, contract);
 *   console.error(message);
 * }
 */
export async function parseContractError(error: any, contract?: Contract): Promise<string> {
    if (!error) return 'Unknown error';
    
    // 1. Check for user rejection
    if (error.code === 4001) {
        return ERROR_CODES['4001'].message;
    }
    
    // 2. Try to parse contract error
    if (error.data && contract?.interface) {
        try {
            const decodedError = contract.interface.parseError(error.data);
            if (decodedError) {
                const errorMessage = formatDecodedError(decodedError);
                console.log("Decoded error:", errorMessage);
                return errorMessage;
            }
        } catch (e) {
            console.log("Failed to parse contract error:", e);
        }
    }
    
    // 3. Check predefined error codes
    const errorCode = getErrorCode(error);
    if (errorCode) {
        return errorCode.message;
    }
    
    // 4. Return original error message or default message
    return error.message || 'Unknown error occurred';
}

/**
 * Format decoded error message
 * Generates readable error message based on error type and parameters
 * 
 * @param {any} decodedError - Decoded error object
 * @returns {string} Formatted error message
 * @private
 */
function formatDecodedError(decodedError: any): string {
    let errorMessage = `Contract Error: ${decodedError.name}`;
    
    if (decodedError.args) {
        const errorType = getErrorTypeFromName(decodedError.name);
        errorMessage += formatErrorArgs(decodedError.args, errorType);
    }
    
    return errorMessage;
}

/**
 * Get error type from error name
 * 
 * @param {string} name - Error name
 * @returns {ErrorType} Error type
 * @private
 */
function getErrorTypeFromName(name: string): ErrorType {
    if (name.includes('InviteCode')) return 'invite';
    if (name.includes('Mint')) return 'mint';
    if (name.includes('Attestation')) return 'passport';
    return 'contract';
}

/**
 * Format error arguments based on error type
 * 
 * @param {any[]} args - Error arguments array
 * @param {ErrorType} type - Error type
 * @returns {string} Formatted arguments string
 * @private
 */
function formatErrorArgs(args: any[], type: ErrorType): string {
    switch (type) {
        case 'invite':
            return ` - Code: ${args[0]}`;
        case 'mint':
            return ` - Type: ${args[0]}`;
        case 'passport':
            return ` - Schema: ${args[0]}`;
        default:
            return args.length > 0 ? ` - Args: ${args.join(', ')}` : '';
    }
}

/**
 * Get error code from error object
 * Checks in order: error code, error data, error message
 * 
 * @param {any} error - Error object
 * @returns {ErrorCode | undefined} Error code object or undefined
 * @private
 */
function getErrorCode(error: any): ErrorCode | undefined {
    // Check error code
    if (error.code && typeof error.code === 'string') {
        return ERROR_CODES[error.code];
    }
    
    // Check error data
    if (error.data && typeof error.data === 'string') {
        const errorCode = error.data.slice(0, 10);
        return ERROR_CODES[errorCode];
    }
    
    // Check error message for error code
    if (error.message && typeof error.message === 'string') {
        const errorData = error.message.match(/data="(0x[a-fA-F0-9]+)"/);
        if (errorData && errorData[1]) {
            return ERROR_CODES[errorData[1]];
        }
    }
    
    return undefined;
} 