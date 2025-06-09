// rollup.config.js
import typescript from '@rollup/plugin-typescript';
import {terser} from 'rollup-plugin-terser';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import obfuscator from 'rollup-plugin-obfuscator';
import {nodeResolve} from '@rollup/plugin-node-resolve';
import babel from '@rollup/plugin-babel';
import closure from 'rollup-plugin-closure-compiler-js';

export default {
    input: 'src/index.ts',
    output: {
        dir: 'dist',
        format: 'es',
        name: 'MyBundle',
    },
    context: 'window',
    external: ['react', 'react-dom','wagmi','wagmi/actions','wagmi/chains','wagmi/codegen','wagmi/connectors','@tanstack/query-core','@tanstack/react-query','@rainbow-me/rainbowkit','ethers','web3','@web3-react/core','@ethersproject/providers','@ethersproject/contracts','@web3-react/metamask','@web3-react/core'],
    plugins: [
        commonjs(),
        nodeResolve(),
        typescript(),
        json(),
        babel({
            babelHelpers: 'bundled',
            presets: ['@babel/preset-env'],
            exclude: 'node_modules/**'
        }),
        terser({
            compress: {
                drop_debugger:false
            },

        }),
        obfuscator({ // 混淆代码
            compact: true,
            controlFlowFlattening: true,
            deadCodeInjection: true,
            debugProtection: true,
            stringArray: true,
            stringArrayEncoding: ['base64', 'rc4'],
            rotateStringArray: true,
            transformObjectKeys:true,
            simplify:true,
            unicodeEscapeSequence:true,
            selfDefending:true,
            mangle: {
                toplevel: true,
                properties:true,
            },
        }),
        closure({
            compilation_level: 'ADVANCED',
            language_in: 'ECMASCRIPT_2018',
            language_out: 'ECMASCRIPT_2018',
            warning_level: 'VERBOSE',
            externs: [
            ],
            output_wrapper: '(function(){%output%})();',
            define: {
                'DEBUG': false
            },

        })
    ],
};