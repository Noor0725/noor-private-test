import vinext from 'vinext';
import {defineConfig} from 'vite';
export default defineConfig(async()=>{
 const {cloudflare}=await import('@cloudflare/vite-plugin');
 return {plugins:[vinext(),cloudflare({viteEnvironment:{name:'rsc',childEnvironments:['ssr']},inspectorPort:false,config:{name:'noor-private-synthetic-test',main:'./worker/index.ts',compatibility_date:'2026-05-15',compatibility_flags:['nodejs_compat'],assets:{binding:'ASSETS',run_worker_first:true},d1_databases:[{binding:'DB',database_name:'noor-private-synthetic-test',database_id:'00000000-0000-4000-8000-000000000000'}],r2_buckets:[{binding:'BUCKET',bucket_name:'noor-private-synthetic-placeholder'}]}})]};
});
