/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    // swcMinify: true,
    webpack: (config, { isServer }) => {
        // Fix cho face-api.js
        if (!isServer) {
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                path: false,
                os: false,
                encoding: false,
                stream: false,
                http: false,
                https: false,
                buffer: false,
                process: false,
                util: false,
                crypto: false,
                net: false,
                tls: false,
                child_process: false,
                dns: false,
            };
        }
        
        // Ignore specific warnings
        config.ignoreWarnings = [
            { module: /node_modules\/face-api\.js/ },
            { module: /node_modules\/@tensorflow/ }
        ];
        
        return config;
    }
};

module.exports = nextConfig;
