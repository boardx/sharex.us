import {page} from './banner.mjs'
export default {fetch(request,env){return page(request,{COPY:env.COPY,ASSETS:env.ASSETS})}}
