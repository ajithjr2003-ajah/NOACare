'use strict';
const express=require('express');
const rateLimit=require('express-rate-limit');
const auth=require('../middleware/authMiddleware');
const {createCsrfProtection}=require('../security/csrfProtection');
const pilot=require('../pilotAdmin/policy.cjs');
const {deliver}=require('../security/pilotFeedback97.cjs');
const router=express.Router();
const limitMessage={success:false,message:'Feedback submission limit reached. Please try again later.'};
const accountLimiter=rateLimit({windowMs:900000,limit:5,keyGenerator:req=>'feedback:'+req.user.id,standardHeaders:true,legacyHeaders:false,message:limitMessage});
const globalLimiter=rateLimit({windowMs:900000,limit:30,keyGenerator:()=> 'feedback:global',standardHeaders:true,legacyHeaders:false,message:limitMessage});
router.post('/',(req,res,next)=>pilot.enabled()&&process.env.NOACARE_TEST_MODE==='true'?next():res.status(404).json({success:false,message:'Feedback is not available.'}),auth,createCsrfProtection(),accountLimiter,globalLimiter,async(req,res)=>{
 const result=await deliver(req.body);return res.status(result.status).json({success:result.status===202,message:result.message});
});
module.exports=router;
