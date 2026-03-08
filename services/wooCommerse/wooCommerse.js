const mm = require('../../utilities/globalModule');
const logger = require('../../utilities/logger');
var request = require('request');

var channelCustomerMapping = "channel_customer_mapping";
var orderMaster = 'order_master';
var viewOrderMaster = 'view_order_master';

exports.getPayload = (req, res) => {
    var supportKey = req.headers['supportkey'];

    try {
        console.log("body", req.body);
        console.log("headers", req.headers);

        mm.executeQueryData(`insert into testing(HEADERS, BODY) values(?,?)`, [JSON.stringify(req.headers), JSON.stringify(req.body)], supportKey, (error, insert) => {
            if (error) {
                console.log(error);
                res.send({
                    "code": 400,
                    "message": "failed"
                })
            }
            else {
                res.status(200).send({
                    "code": 200,
                    "message": "success"
                })
            }
        })
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}

exports.create = (req, res) => {
    var systemDate = mm.getSystemDate();
    var supportKey = req.headers["supportKey"];

    var data = {
        "CHANNEL_ID": 2,
        "CUSTOMER_ID": req.body.user_id,
        "PAYLOAD_DATA": JSON.stringify({
            "key_id": req.body.key_id,
            "user_id": req.body.user_id,
            "consumer_key": req.body.consumer_key,
            "consumer_secret": req.body.consumer_secret,
            "key_permissions": req.body.key_permissions
        }),
        "CREATED_MODIFIED_DATE": systemDate,
        "STATUS": 1,
        "ARCHIVE_FLAG": 0,
        "IS_VERIFY": 0
    }

    try {
        if (req.body.key_id && req.body.user_id && req.body.consumer_key && req.body.consumer_secret && req.body.key_permissions) {
            mm.executeQueryData('INSERT INTO ' + channelCustomerMapping + ' SET ?', data, supportKey, (error, results) => {
                if (error) {
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to save channelCustomerMapping information..."
                    });
                }
                else {
                    res.send({
                        "code": 200,
                        "message": "channelCustomerMapping information saved successfully...",
                        "ID": results.insertId
                    });
                }
            });
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing.."
            })
        }
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}

exports.verifyShop_old = (req, res) => {
    var supportKey = req.headers["supportKey"],
        shopName = req.body.shop_name,
        CUSTOMER_ID = req.body.user_id,
        IS_VERIFY = req.body.is_verify ? 1 : 0;
    try {
        if (shopName && shopName != ' ' && CUSTOMER_ID && CUSTOMER_ID != ' ' && IS_VERIFY) {
            mm.executeQueryData(`SELECT ID, PAYLOAD_DATA FROM channel_customer_mapping WHERE CREATED_MODIFIED_DATE BETWEEN NOW() - INTERVAL 5 MINUTE AND NOW() AND CUSTOMER_ID = ? AND IS_VERIFY = 0 AND CHANNEL_ID = 2 limit 1;`, CUSTOMER_ID, supportKey, (error, results) => {
                if (error) {
                    console.log(error);
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to get channelCustomerMapping information..."
                    });
                }
                else {
                    if (results.length > 0) {
                        let query = `update channel_customer_mapping set IS_VERIFY = 1, SHOP_NAME = ? where ID = ?`
                        let queryData = [shopName, results[0].ID]
                        if (IS_VERIFY === 0) {
                            query = `delete from channel_customer_mapping where ID = ?;`
                            queryData = [results[0].ID]
                        }
                        const connection = mm.openConnection()
                        mm.executeDML(query, queryData, supportKey, connection, (error, updateData) => {
                            if (error) {
                                console.log(error);
                                mm.rollbackConnection(connection);
                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                res.send({
                                    "code": 400,
                                    "message": "Failed to get channelCustomerMapping information..."
                                });
                            }
                            else {
								console.log("IS_VERIFY", IS_VERIFY)
                                if (IS_VERIFY == 1) {
                                    var payloadData = JSON.parse(results[0].PAYLOAD_DATA);
                                    const auth = Buffer.from(`${payloadData.consumer_key}:${payloadData.consumer_secret}`).toString('base64');
                                    var options = {
                                        'method': 'POST',
                                        'url': `${shopName}/wp-json/wc/v3/webhooks`,
                                        'headers': {
                                            'Content-Type': 'application/json',
                                            'Authorization': `Basic ${auth}`
                                        },
                                        body: JSON.stringify({
                                            "name": "Order Created",
                                            "topic": "order.created",
                                            "delivery_url": "https://wcm.shipdartexpress.com/createOrderForWooCommerse"
                                        })
                                    };

                                    request(options, function (error, response, body) {
                                        if (error) {
                                            console.log(error);
                                            mm.rollbackConnection(connection);
                                            res.send({
                                                "code": 400,
                                                "message": "Wrong with wooCommerse server"
                                            })
                                        }
                                        else {
											 body = JSON.parse(body);
                                            if (body.status == "active") {
                                                mm.commitConnection(connection)
                                                res.send({
                                                    "code": 200,
                                                    "message": "channelCustomerMapping information saved successfully..."
                                                });
                                            }
                                            else {
                                                mm.rollbackConnection(connection)
                                                res.send({
                                                    "code": 400,
                                                    "message": "Verification Failed.."
                                                });
                                            }
                                        }
                                    });
                                }
                                else {
                                    mm.rollbackConnection(connection)
                                    res.send({
                                        "code": 400,
                                        "message": "Verification Failed.."
                                    });
                                }
                            }
                        })
                    }
                    else {
                        res.send({
                            "code": 404,
                            "message": "channelCustomerMapping information not found.."
                        });
                    }

                }
            });
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing.."
            })
        }

    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }

}

exports.createOrderForWooCommerse_old = (req, res) => {
    var systemDate = mm.getSystemDate();
    var supportKey = req.headers["supportKey"];
    let shopifyData = req.body;

    var data = {
        "ORDER_DATETIME": systemDate,
        "MOBILE_NO": shopifyData.billing.phone,
        "DELIVER_TO": shopifyData.billing.first_name + ' ' + shopifyData.billing.last_name,
        "EMAIL_ID": shopifyData.billing.email,
        "ADDRESS": shopifyData.shipping.address_1 + ', ' + shopifyData.shipping.address_2,
        "LANDMARK": null,
        "PINCODE_ID": shopifyData.shipping.postcode,
        "PICKUP_ADDRESS": null,
        "PICKUP_CONTACT_PERSON": null,
        "PICKUP_MOBILE_NO": null,
        "PICKUP_EMAIL_ID": null,
        "PICKUP_ALT_MOBILE_NO": null,
        "PICKUP_LANDMARK": null,
        "PICKUP_PINCODE_ID": null,
        "DEAD_WEIGHT": 0,
        "LENGTH": 0,
        "WIDTH": 0,
        "HEIGHT": 0,
        "CREATED_MODIFIED_DATE": systemDate,
        "PAYMENT_MODE": null,
        "ORDER_AMOUNT": 0,
        "ORDER_STATUS": "P",
        "CUSTOMER_ID": null,
        "IS_SHIPPED": 0,
        "PAID_AMOUNT": 0,
        "COD_AMOUNT": 0,
        "COD_PAID_AMOUNT": 0,
        "C_ID": 0,
        "RTO_AMOUNT": 0
    };
	
    shopifyData.payment_method == 'cod' ? data.PAYMENT_MODE = "COD" : data.PAYMENT_MODE = "P";
    data.CREATED_MODIFIED_DATE = systemDate;
    data.ORDER_DATETIME = systemDate;
    const items = shopifyData.line_items;

    const orderDetails = [];

    for (let i = 0; i < items.length; i++) {

        let rec = {
            "PRODUCT_NAME": items[i].name,
            "PER_UNIT_PRICE": parseFloat(items[i].subtotal) / parseFloat(items[i].quantity),
            "TOTAL_UNIT": parseFloat(items[i].quantity),
            "PRODUCT_CATEGORY": "None"
        }
        orderDetails.push(rec)
    }

    const shopName = req.headers["x-wc-webhook-source"];

    try {
        if (orderDetails.length > 0) {

            mm.executeQueryData(`select CUSTOMER_ID from channel_customer_mapping where SHOP_NAME = ? AND STATUS = 1 AND IS_VERIFY = 1 AND ARCHIVE_FLAG = 0`, [shopName], supportKey, (error, getCustomerId) => {
                if (error) {
                    console.log(error)
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to get customerId information..."
                    });
                }
                else {
                    if (getCustomerId.length > 0) {
                        data.CUSTOMER_ID = getCustomerId[0].CUSTOMER_ID;
                        data.ORDER_NO = 'SDP/' + (systemDate.split(' ')[0]).split('-')[0] + (systemDate.split(' ')[0]).split('-')[1] + (systemDate.split(' ')[0]).split('-')[2] + (systemDate.split(' ')[1]).split(':')[0] + (systemDate.split(' ')[1]).split(':')[1] + (systemDate.split(' ')[1]).split(':')[2];

                        if (data.PINCODE_ID && data.PINCODE_ID != ' ') {
                            mm.executeQueryData(`select ID from pincode_master where PINCODE = ?`, data.PINCODE_ID, supportKey, (error, getPincodeId) => {
                                if (error) {
                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                    res.send({
                                        "code": 400,
                                        "message": "Failed to get pincode information..."
                                    });
                                }
                                else {
                                    if (getPincodeId.length > 0) {
                                        data.PINCODE_ID = getPincodeId[0].ID;
                                        const connection = mm.openConnection();
                                        mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                            if (error) {
                                                console.log(error)
                                                mm.rollbackConnection(connection)
                                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                res.send({
                                                    "code": 400,
                                                    "message": "Failed to save orderMaster information..."
                                                });
                                            }
                                            else {
                                                var recordData = [];
                                                var cod_amount = 0;
                                                for (let i = 0; i < orderDetails.length; i++) {
                                                    let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                                    recordData.push(rec);
                                                    cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                                }
                                                mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                                    if (error) {
                                                        console.log(error)
                                                        mm.rollbackConnection(connection)
                                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                        res.send({
                                                            "code": 400,
                                                            "message": "Failed to save orderDetails information..."
                                                        });
                                                    }
                                                    else {
                                                        mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                            if (error) {
                                                                console.log(error)
                                                                mm.rollbackConnection(connection)
                                                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                res.send({
                                                                    "code": 400,
                                                                    "message": "Failed to update order information..."
                                                                });
                                                            }
                                                            else {
                                                                mm.commitConnection(connection)
                                                                res.send({
                                                                    "code": 200,
                                                                    "message": "orderMaster information saved successfully...",
                                                                });
                                                            }
                                                        })
                                                    }
                                                })
                                            }
                                        });
                                    }
                                    else {
                                        res.send({
                                            "code": 404,
                                            "message": "Pincode not found..."
                                        });
                                    }
                                }
                            })
                        }
                        else {
                            data.PINCODE_ID = null
                            const connection = mm.openConnection();
                            mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                if (error) {
                                    console.log(error)
                                    mm.rollbackConnection(connection)
                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                    res.send({
                                        "code": 400,
                                        "message": "Failed to save orderMaster information..."
                                    });
                                }
                                else {
                                    var recordData = [];
                                    var cod_amount = 0;
                                    for (let i = 0; i < orderDetails.length; i++) {
                                        let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                        recordData.push(rec);
                                        cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                    }
                                    mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                        if (error) {
                                            console.log(error)
                                            mm.rollbackConnection(connection)
                                            logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                            res.send({
                                                "code": 400,
                                                "message": "Failed to save orderDetails information..."
                                            });
                                        }
                                        else {
                                            mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                if (error) {
                                                    console.log(error)
                                                    mm.rollbackConnection(connection)
                                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                    res.send({
                                                        "code": 400,
                                                        "message": "Failed to update order information..."
                                                    });
                                                }
                                                else {
                                                    mm.commitConnection(connection)
                                                    res.send({
                                                        "code": 200,
                                                        "message": "orderMaster information saved successfully...",
                                                    });
                                                }
                                            })
                                        }
                                    })
                                }
                            });
                        }
                    }
                    else {
                        res.send({
                            "code": 304,
                            "message": "customerId not found..."
                        });
                    }
                }
            })
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing"
            })
        }
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}

exports.verifyShop_old = (req, res) => {
    var supportKey = req.headers["supportKey"],
        shopName = req.body.shop_name,
        CUSTOMER_ID = req.body.user_id,
        IS_VERIFY = req.body.is_verify ? 1 : 0;
    try {
        if (shopName && shopName != ' ' && CUSTOMER_ID && CUSTOMER_ID != ' ' && IS_VERIFY) {
            mm.executeQueryData(`SELECT ID, PAYLOAD_DATA FROM channel_customer_mapping WHERE CREATED_MODIFIED_DATE BETWEEN NOW() - INTERVAL 5 MINUTE AND NOW() AND CUSTOMER_ID = ? AND IS_VERIFY = 0 AND CHANNEL_ID = 2 limit 1;`, CUSTOMER_ID, supportKey, (error, results) => {
                if (error) {
                    console.log(error);
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to get channelCustomerMapping information..."
                    });
                }
                else {
                    if (results.length > 0) {
                        let query = `update channel_customer_mapping set IS_VERIFY = 1, SHOP_NAME = ? where ID = ?`
                        let queryData = [shopName, results[0].ID]
                        if (IS_VERIFY === 0) {
                            query = `delete from channel_customer_mapping where ID = ?;`
                            queryData = [results[0].ID]
                        }
                        const connection = mm.openConnection();
                        mm.executeDML(`update channel_customer_mapping set ARCHIVE_FLAG = 1, IS_VERIFY = 0, STATUS = 0 where SHOP_NAME = ? AND CHANNEL_ID = 2`, shopName, supportKey, connection, (error, deactivatePreviousStore) => {
                            if (error) {
                                console.log(error);
                                mm.rollbackConnection(connection)
                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                res.send({
                                    "code": 400,
                                    "message": "Failed to get deactivate Previous Store information..."
                                });
                            }
                            else {
                                mm.executeDML(query, queryData, supportKey, connection, (error, updateData) => {
                                    if (error) {
                                        console.log(error);
                                        mm.rollbackConnection(connection);
                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                        res.send({
                                            "code": 400,
                                            "message": "Failed to get channelCustomerMapping information..."
                                        });
                                    }
                                    else {
                                        if (IS_VERIFY === 1) {
                                            var payloadData = JSON.parse(results[0].PAYLOAD_DATA);
                                            const auth = Buffer.from(`${payloadData.consumer_key}:${payloadData.consumer_secret}`).toString('base64');
                                            var options = {
                                                'method': 'POST',
                                                'url': `${shopName}/wp-json/wc/v3/webhooks`,
                                                'headers': {
                                                    'Content-Type': 'application/json',
                                                    'Authorization': `Basic ${auth}`
                                                },
                                                body: JSON.stringify({
                                                    "name": "Order Created",
                                                    "topic": "order.created",
                                                    "delivery_url": "https://wcm.shipdartexpress.com/createOrderForWooCommerse"
                                                })
                                            };

                                            request(options, function (error, response, body) {
                                                if (error) {
                                                    console.log(error);
                                                    mm.rollbackConnection(connection);
                                                    res.send({
                                                        "code": 400,
                                                        "message": "Wrong with wooCommerse server"
                                                    })
                                                }
                                                else {
                                                    body = JSON.parse(body);
													console.log("body",body)
                                                    if (body.status == "active") {
                                                        mm.commitConnection(connection)
                                                        res.send({
                                                            "code": 200,
                                                            "message": "channelCustomerMapping information saved successfully..."
                                                        });
                                                    }
                                                    else {
                                                        mm.rollbackConnection(connection)
                                                        res.send({
                                                            "code": 400,
                                                            "message": "Verification Failed.."
                                                        });
                                                    }
                                                }
                                            });
                                        }
                                        else {
                                            mm.rollbackConnection(connection)
                                            res.send({
                                                "code": 400,
                                                "message": "Verification Failed.."
                                            });
                                        }
                                    }
                                })
                            }
                        })
                    }
                    else {
                        res.send({
                            "code": 404,
                            "message": "channelCustomerMapping information not found.."
                        });
                    }
                }
            });
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing.."
            })
        }
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}

exports.verifyShop = (req, res) => {
    var supportKey = req.headers["supportKey"],
        shopName = (req.body.shop_name).trim(),
        CUSTOMER_ID = req.body.user_id,
        IS_VERIFY = req.body.is_verify ? 1 : 0;
    try {
        if (shopName && shopName != '' && CUSTOMER_ID && CUSTOMER_ID != ' ' && IS_VERIFY) {
            mm.executeQueryData(`SELECT ID, PAYLOAD_DATA FROM channel_customer_mapping WHERE CREATED_MODIFIED_DATE BETWEEN NOW() - INTERVAL 5 MINUTE AND NOW() AND CUSTOMER_ID = ? AND IS_VERIFY = 0 AND CHANNEL_ID = 2 order by ID desc limit 1;`, CUSTOMER_ID, supportKey, (error, results) => {
                if (error) {
                    console.log(error);
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to get channelCustomerMapping information..."
                    });
                }
                else {
                    if (results.length > 0) {
                        let query = `update channel_customer_mapping set IS_VERIFY = 1, SHOP_NAME = ? where ID = ?`
                        let queryData = [shopName, results[0].ID]
                        if (IS_VERIFY === 0) {
                            query = `delete from channel_customer_mapping where ID = ?;`
                            queryData = [results[0].ID]
                        }
                        const connection = mm.openConnection();
                        mm.executeDML(`update channel_customer_mapping set ARCHIVE_FLAG = 1, IS_VERIFY = 0, STATUS = 0 where SHOP_NAME = ? AND CHANNEL_ID = 2`, shopName, supportKey, connection, (error, deactivatePreviousStore) => {
                            if (error) {
                                console.log(error);
                                mm.rollbackConnection(connection)
                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                res.send({
                                    "code": 400,
                                    "message": "Failed to get deactivate Previous Store information..."
                                });
                            }
                            else {
                                mm.executeDML(query, queryData, supportKey, connection, (error, updateData) => {
                                    if (error) {
                                        console.log(error);
                                        mm.rollbackConnection(connection);
                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                        res.send({
                                            "code": 400,
                                            "message": "Failed to get channelCustomerMapping information..."
                                        });
                                    }
                                    else {
                                        if (IS_VERIFY === 1) {
                                            var payloadData = JSON.parse(results[0].PAYLOAD_DATA);
                                            const auth = Buffer.from(`${payloadData.consumer_key}:${payloadData.consumer_secret}`).toString('base64');
                                            var options = {
                                                'method': 'POST',
                                                'url': `${shopName}/wp-json/wc/v3/webhooks`,
                                                'headers': {
                                                    'Content-Type': 'application/json',
                                                    'Authorization': `Basic ${auth}`
                                                },
                                                body: JSON.stringify({
                                                    "name": "Order Created",
                                                    "topic": "order.created",
                                                    "delivery_url": "https://wcm.shipdartexpress.com/createOrderForWooCommerse"
                                                })
                                            };

                                            request(options, function (error, response, body) {
                                                if (error) {
                                                    console.log(error);
                                                    mm.rollbackConnection(connection);
                                                    res.send({
                                                        "code": 400,
                                                        "message": "Wrong with wooCommerse server"
                                                    })
                                                }
                                                else {
                                                    body = JSON.parse(body);
                                                    if (body.status == "active") {
                                                        mm.executeDML(`update channel_customer_mapping set WEBHOOK_ID = ? where ID = ?`, [body.id, results[0].ID], supportKey, connection, (error, updateWebhookId) => {
                                                            if (error) {
                                                                console.log(error);
                                                                mm.rollbackConnection(connection);
                                                                res.send({
                                                                    "code": 400,
                                                                    "message": "Fail to update webhook id"
                                                                })
                                                            }
                                                            else {
                                                                mm.commitConnection(connection)
                                                                res.send({
                                                                    "code": 200,
                                                                    "message": "channelCustomerMapping information saved successfully..."
                                                                });
                                                            }
                                                        })
                                                    }
                                                    else {
                                                        mm.rollbackConnection(connection)
                                                        res.send({
                                                            "code": 400,
                                                            "message": "Verification Failed.."
                                                        });
                                                    }
                                                }
                                            });
                                        }
                                        else {
                                            mm.rollbackConnection(connection)
                                            res.send({
                                                "code": 400,
                                                "message": "Verification Failed.."
                                            });
                                        }
                                    }
                                })
                            }
                        })
                    }
                    else {
                        res.send({
                            "code": 404,
                            "message": "channelCustomerMapping information not found.."
                        });
                    }
                }
            });
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing.."
            })
        }
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}

exports.createOrderForWooCommerse = (req, res) => {

    var systemDate = mm.getSystemDate();
    var supportKey = req.headers["supportKey"];
    let shopifyData = req.body;

    var data = {
        "ORDER_DATETIME": systemDate,
        "MOBILE_NO": shopifyData.billing.phone,
        "DELIVER_TO": shopifyData.billing.first_name + ' ' + shopifyData.billing.last_name,
        "EMAIL_ID": shopifyData.billing.email,
        "ADDRESS": shopifyData.shipping.address_1 + ', ' + shopifyData.shipping.address_2,
        "LANDMARK": null,
        "PINCODE_ID": shopifyData.shipping.postcode,
        "PICKUP_ADDRESS": null,
        "PICKUP_CONTACT_PERSON": null,
        "PICKUP_MOBILE_NO": null,
        "PICKUP_EMAIL_ID": null,
        "PICKUP_ALT_MOBILE_NO": null,
        "PICKUP_LANDMARK": null,
        "PICKUP_PINCODE_ID": null,
        "DEAD_WEIGHT": 0,
        "LENGTH": 0,
        "WIDTH": 0,
        "HEIGHT": 0,
        "CREATED_MODIFIED_DATE": systemDate,
        "PAYMENT_MODE": null,
        "ORDER_AMOUNT": 0,
        "ORDER_STATUS": "P",
        "CUSTOMER_ID": null,
        "IS_SHIPPED": 0,
        "PAID_AMOUNT": 0,
        "COD_AMOUNT": 0,
        "COD_PAID_AMOUNT": 0,
        "C_ID": 0,
        "RTO_AMOUNT": 0
    };

    shopifyData.payment_method == 'cod' ? data.PAYMENT_MODE = "COD" : data.PAYMENT_MODE = "P";
    data.CREATED_MODIFIED_DATE = systemDate;
    data.ORDER_DATETIME = systemDate;
    const items = shopifyData.line_items;

    const orderDetails = [];


    for (let i = 0; i < items.length; i++) {

        let rec = {
            "PRODUCT_NAME": items[i].name,
            "PER_UNIT_PRICE": parseFloat(items[i].subtotal) / parseFloat(items[i].quantity),
            "TOTAL_UNIT": parseFloat(items[i].quantity),
            "PRODUCT_CATEGORY": "None"
        }
        orderDetails.push(rec)
    }

    const shopName = req.headers["x-wc-webhook-source"];
    const webhookID = req.headers["x-wc-webhook-id"];

    try {
        if (orderDetails.length > 0) {

            mm.executeQueryData(`select CUSTOMER_ID, WEBHOOK_ID from channel_customer_mapping where SHOP_NAME = ? AND STATUS = 1 AND IS_VERIFY = 1 AND ARCHIVE_FLAG = 0`, [shopName], supportKey, (error, getCustomerId) => {
                if (error) {
                    console.log(error)
                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                    res.send({
                        "code": 400,
                        "message": "Failed to get customerId information..."
                    });
                }
                else {
                    if (getCustomerId.length > 0 && getCustomerId[0].WEBHOOK_ID == webhookID) {
                        data.CUSTOMER_ID = getCustomerId[0].CUSTOMER_ID;
                        data.ORDER_NO = 'SDP/' + (systemDate.split(' ')[0]).split('-')[0] + (systemDate.split(' ')[0]).split('-')[1] + (systemDate.split(' ')[0]).split('-')[2] + (systemDate.split(' ')[1]).split(':')[0] + (systemDate.split(' ')[1]).split(':')[1] + (systemDate.split(' ')[1]).split(':')[2];

                        if (data.PINCODE_ID && data.PINCODE_ID != ' ') {
                            mm.executeQueryData(`select ID from pincode_master where PINCODE = ?`, data.PINCODE_ID, supportKey, (error, getPincodeId) => {
                                if (error) {
                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                    res.send({
                                        "code": 400,
                                        "message": "Failed to get pincode information..."
                                    });
                                }
                                else {
                                    if (getPincodeId.length > 0) {
                                        data.PINCODE_ID = getPincodeId[0].ID;
                                        const connection = mm.openConnection();
                                        if (items.length === 1) {
                                            mm.executeQueryData(
                                                "SELECT * FROM product_catalouge WHERE CUSTOMER_ID = ? AND NAME = ?",
                                                [getCustomerId[0].CUSTOMER_ID, items[0].name],
                                                "",
                                                (err, itemRow) => {
                                                    if (err) {
                                                        console.log("createOrderForWoocom product_catalouge error", err);
                                                        return res.send({
                                                            code: 400,
                                                            message: "Internal Server Error",
                                                        });
                                                    }

                                                    if (itemRow && itemRow.length > 0) {
                                                        const item = itemRow[0];

                                                        mm.executeQueryData(
                                                            "SELECT * FROM view_address_master WHERE CONTACT_PERSON = ?",
                                                            [item.WAREHOUSE_NAME],
                                                            "",
                                                            (pickupErr, pickupRow) => {
                                                                if (pickupErr) {
                                                                    console.log("createOrderForWoocom pickup error", pickupErr);
                                                                    return res.send({
                                                                        code: 400,
                                                                        message: "Internal Server Error",
                                                                    });
                                                                }

                                                                if (!pickupRow || pickupRow.length === 0) {
                                                                    console.log("Pickup address not found");
                                                                    return res.send({
                                                                        code: 400,
                                                                        message: "Pickup address not found",
                                                                    });
                                                                }

                                                                const pickupAddress = pickupRow[0];

                                                                data.LENGTH = item.LENGTH;
                                                                data.WIDTH = item.WIDTH;
                                                                data.HEIGHT = item.HEIGHT;
                                                                data.DEAD_WEIGHT = item.WEIGHT;
                                                                data.CUSTOMER_ID = item.CUSTOMER_ID;

                                                                const volWght = (item.LENGTH * item.WIDTH * item.HEIGHT) / 5000;
                                                                data.CHARGABLE_WEIGHT = volWght > item.WEIGHT ? volWght : item.WEIGHT;

                                                                data.PICKUP_ADDRESS = pickupAddress.ADDRESS;
                                                                data.PICKUP_CONTACT_PERSON = pickupAddress.DISPLAY_NAME;
                                                                data.PICKUP_PINCODE_ID = pickupAddress.PINCODE_ID;
                                                                data.MOBILE_NO = pickupAddress.MOBILE_NO;
                                                                data.EMAIL_ID = pickupAddress.EMAIL_ID;
                                                                mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                                                    if (error) {
                                                                        console.log(error)
                                                                        mm.rollbackConnection(connection)
                                                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                        res.send({
                                                                            "code": 400,
                                                                            "message": "Failed to save orderMaster information..."
                                                                        });
                                                                    }
                                                                    else {
                                                                        var recordData = [];
                                                                        var cod_amount = 0;
                                                                        for (let i = 0; i < orderDetails.length; i++) {
                                                                            let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                                                            recordData.push(rec);
                                                                            cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                                                        }
                                                                        mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                                                            if (error) {
                                                                                console.log(error)
                                                                                mm.rollbackConnection(connection)
                                                                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                                res.send({
                                                                                    "code": 400,
                                                                                    "message": "Failed to save orderDetails information..."
                                                                                });
                                                                            }
                                                                            else {
                                                                                mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                                                    if (error) {
                                                                                        console.log(error)
                                                                                        mm.rollbackConnection(connection)
                                                                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                                        res.send({
                                                                                            "code": 400,
                                                                                            "message": "Failed to update order information..."
                                                                                        });
                                                                                    }
                                                                                    else {
                                                                                        mm.commitConnection(connection)
                                                                                        res.send({
                                                                                            "code": 200,
                                                                                            "message": "orderMaster information saved successfully...",
                                                                                        });
                                                                                    }
                                                                                })
                                                                            }
                                                                        })
                                                                    }
                                                                });
                                                                // ? Continue your next logic here (like inserting into order_master)
                                                            }
                                                        );
                                                    } else {
                                                        mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                                            if (error) {
                                                                console.log(error)
                                                                mm.rollbackConnection(connection)
                                                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                res.send({
                                                                    "code": 400,
                                                                    "message": "Failed to save orderMaster information..."
                                                                });
                                                            }
                                                            else {
                                                                var recordData = [];
                                                                var cod_amount = 0;
                                                                for (let i = 0; i < orderDetails.length; i++) {
                                                                    let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                                                    recordData.push(rec);
                                                                    cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                                                }
                                                                mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                                                    if (error) {
                                                                        console.log(error)
                                                                        mm.rollbackConnection(connection)
                                                                        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                        res.send({
                                                                            "code": 400,
                                                                            "message": "Failed to save orderDetails information..."
                                                                        });
                                                                    }
                                                                    else {
                                                                        mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                                            if (error) {
                                                                                console.log(error)
                                                                                mm.rollbackConnection(connection)
                                                                                logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                                res.send({
                                                                                    "code": 400,
                                                                                    "message": "Failed to update order information..."
                                                                                });
                                                                            }
                                                                            else {
                                                                                mm.commitConnection(connection)
                                                                                res.send({
                                                                                    "code": 200,
                                                                                    "message": "orderMaster information saved successfully...",
                                                                                });
                                                                            }
                                                                        })
                                                                    }
                                                                })
                                                            }
                                                        });
                                                    }
                                                }
                                            );
                                        } else {
                                            mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                                if (error) {
                                                    console.log(error)
                                                    mm.rollbackConnection(connection)
                                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                    res.send({
                                                        "code": 400,
                                                        "message": "Failed to save orderMaster information..."
                                                    });
                                                }
                                                else {
                                                    var recordData = [];
                                                    var cod_amount = 0;
                                                    for (let i = 0; i < orderDetails.length; i++) {
                                                        let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                                        recordData.push(rec);
                                                        cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                                    }
                                                    mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                                        if (error) {
                                                            console.log(error)
                                                            mm.rollbackConnection(connection)
                                                            logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                            res.send({
                                                                "code": 400,
                                                                "message": "Failed to save orderDetails information..."
                                                            });
                                                        }
                                                        else {
                                                            mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                                if (error) {
                                                                    console.log(error)
                                                                    mm.rollbackConnection(connection)
                                                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                                    res.send({
                                                                        "code": 400,
                                                                        "message": "Failed to update order information..."
                                                                    });
                                                                }
                                                                else {
                                                                    mm.commitConnection(connection)
                                                                    res.send({
                                                                        "code": 200,
                                                                        "message": "orderMaster information saved successfully...",
                                                                    });
                                                                }
                                                            })
                                                        }
                                                    })
                                                }
                                            });
                                        }


                                        // mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                        //     if (error) {
                                        //         console.log(error)
                                        //         mm.rollbackConnection(connection)
                                        //         logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                        //         res.send({
                                        //             "code": 400,
                                        //             "message": "Failed to save orderMaster information..."
                                        //         });
                                        //     }
                                        //     else {
                                        //         var recordData = [];
                                        //         var cod_amount = 0;
                                        //         for (let i = 0; i < orderDetails.length; i++) {
                                        //             let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                        //             recordData.push(rec);
                                        //             cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                        //         }
                                        //         mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                        //             if (error) {
                                        //                 console.log(error)
                                        //                 mm.rollbackConnection(connection)
                                        //                 logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                        //                 res.send({
                                        //                     "code": 400,
                                        //                     "message": "Failed to save orderDetails information..."
                                        //                 });
                                        //             }
                                        //             else {
                                        //                 mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                        //                     if (error) {
                                        //                         console.log(error)
                                        //                         mm.rollbackConnection(connection)
                                        //                         logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                        //                         res.send({
                                        //                             "code": 400,
                                        //                             "message": "Failed to update order information..."
                                        //                         });
                                        //                     }
                                        //                     else {
                                        //                         mm.commitConnection(connection)
                                        //                         res.send({
                                        //                             "code": 200,
                                        //                             "message": "orderMaster information saved successfully...",
                                        //                         });
                                        //                     }
                                        //                 })
                                        //             }
                                        //         })
                                        //     }
                                        // });
                                    }
                                    else {
                                        res.send({
                                            "code": 404,
                                            "message": "Pincode not found..."
                                        });
                                    }
                                }
                            })
                        }
                        else {
                            data.PINCODE_ID = null
                            const connection = mm.openConnection();
                            mm.executeDML('INSERT INTO ' + orderMaster + ' SET ?', data, supportKey, connection, (error, results) => {
                                if (error) {
                                    console.log(error)
                                    mm.rollbackConnection(connection)
                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                    res.send({
                                        "code": 400,
                                        "message": "Failed to save orderMaster information..."
                                    });
                                }
                                else {
                                    var recordData = [];
                                    var cod_amount = 0;
                                    for (let i = 0; i < orderDetails.length; i++) {
                                        let rec = [orderDetails[i].PRODUCT_NAME, orderDetails[i].PER_UNIT_PRICE, orderDetails[i].TOTAL_UNIT, orderDetails[i].PRODUCT_CATEGORY, mm.getSystemDate(), results.insertId];
                                        recordData.push(rec);
                                        cod_amount = data.PAYMENT_MODE == 'COD' ? cod_amount + (orderDetails[i].PER_UNIT_PRICE * orderDetails[i].TOTAL_UNIT) : 0;
                                    }
                                    mm.executeDML(`insert into order_details(PRODUCT_NAME, PER_UNIT_PRICE, TOTAL_UNIT, PRODUCT_CATEGORY, CREATED_MODIFIED_DATE, ORDER_ID) values ? ;`, [recordData], supportKey, connection, (error, insertDetails) => {
                                        if (error) {
                                            console.log(error)
                                            mm.rollbackConnection(connection)
                                            logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                            res.send({
                                                "code": 400,
                                                "message": "Failed to save orderDetails information..."
                                            });
                                        }
                                        else {
                                            mm.executeDML(`update order_master set COD_AMOUNT = ?, COD_PAID_AMOUNT = 0 where ID = ?`, [(data.PAYMENT_MODE == 'COD' ? cod_amount : 0), results.insertId], supportKey, connection, (error, updateOrder) => {
                                                if (error) {
                                                    console.log(error)
                                                    mm.rollbackConnection(connection)
                                                    logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
                                                    res.send({
                                                        "code": 400,
                                                        "message": "Failed to update order information..."
                                                    });
                                                }
                                                else {
                                                    mm.commitConnection(connection)
                                                    res.send({
                                                        "code": 200,
                                                        "message": "orderMaster information saved successfully...",
                                                    });
                                                }
                                            })
                                        }
                                    })
                                }
                            });
                        }
                    }
                    else {
                        res.send({
                            "code": 304,
                            "message": "customerId not found..."
                        });
                    }
                }
            })
        }
        else {
            res.send({
                "code": 404,
                "message": "Parameter Missing"
            })
        }
    } catch (error) {
        console.log(error);
        logger.error(req.url, req.method, JSON.stringify(error), req.baseUrl + req.url)
    }
}