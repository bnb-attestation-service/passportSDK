import { useEffect, useRef, useState } from 'react';

/**
 * Options for creating and managing an iframe
 * @interface UseIframeOptions
 * @property {string} src - The URL of the iframe
 * @property {number} [timeout] - The timeout for iframe loading in milliseconds, default is 10 seconds
 * @property {boolean} [visible] - Whether the iframe is visible, default is false (hidden)
 */
interface UseIframeOptions {
    /** The URL of the iframe */
    src: string;
    /** The timeout for iframe loading in milliseconds, default is 10 seconds */
    timeout?: number;
    /** Whether the iframe is visible, default is false (hidden) */
    visible?: boolean;
}

/**
 * Hook for creating and managing an iframe element
 * Creates a hidden iframe with specified URL and handles its lifecycle
 * 
 * @param {UseIframeOptions} options - Configuration options for the iframe
 * @returns {Object} Object containing iframe reference and loading state
 * @property {React.RefObject<HTMLIFrameElement>} iframeRef - Reference to the iframe element
 * @property {boolean} loaded - Whether the iframe has finished loading
 * 
 * @example
 * const { iframeRef, loaded } = useCreate({
 *   src: 'https://example.com',
 *   timeout: 5000,
 *   visible: false
 * });
 */
export function useCreate(options: UseIframeOptions) {
    const { src, visible = false } = options;
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        // Create iframe element
        const iframe = document.createElement('iframe');
        iframe.src = src;
        iframe.style.display = 'none';
        iframe.style.border = 'none';
        iframe.style.width = '100%';
        iframe.style.height = '100%';
        
        // Set sandbox attributes using setAttribute instead of direct assignment
        iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
        
        // Append iframe to document body
        document.body.appendChild(iframe);
        iframeRef.current = iframe;

        // Handle iframe load event
        const onLoad = () => {
            setLoaded(true);
        };
        iframe.addEventListener('load', onLoad);

        // Cleanup function
        return () => {
            if (iframeRef.current) {
                document.body.removeChild(iframeRef.current);
                iframeRef.current = null;
            }
            iframe.removeEventListener('load', onLoad);
        };
    }, [src, visible]);

    return { iframeRef, loaded };
}