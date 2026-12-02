import { HttpError } from 'grammy';

export function isNetworkError(err){
    return (
        err instanceof HttpError || 
        String(err?.message ||"").includes('Network request for')
    );
};


export function isBlockedError(err){
    const description = err?.description || err.message || "";
    return (
        err?.error_code === 403 ||
        description.includes('Bot was blocked by the user') ||
        description.includes('User is deactivated')
    )
}