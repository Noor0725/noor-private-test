// TEST HARNESS ONLY. Never bundled in app routes. No real account identity here.
import {handleNoor} from '../../lib/noor/service.mjs';
const testWorker = {fetch(request,env){return handleNoor(request,env,request.headers.get('x-test-owner'));}};
export default testWorker;
