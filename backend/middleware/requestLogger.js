module.exports=(req,res,next)=>{const start=Date.now(),path=req.originalUrl.split('?')[0];res.on('finish',()=>console.log(`[${req.method}] ${path} ${res.statusCode} ${Date.now()-start}ms`));next()};
