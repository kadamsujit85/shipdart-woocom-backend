const express = require("express");
const router = express.Router();
var globalService = require("../services/global");

router

    .post('/getPayload', require('../services/wooCommerse/wooCommerse').getPayload)
    .post('/createOrderForWooCommerse', require('../services/wooCommerse/wooCommerse').createOrderForWooCommerse)
	
    .post('/create', require('../services/wooCommerse/wooCommerse').create)
	.post('/verifyShop', require('../services/wooCommerse/wooCommerse').verifyShop)

    //.all("*", globalService.checkAuthorization)
   // .use("/api", globalService.checkToken)


// .post("/upload/orderDetails", require("../services/global").orderDetails)


module.exports = router;