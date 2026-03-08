const jwt = require('jsonwebtoken');
const mm = require('../utilities/globalModule');
const formidable = require('formidable');
const path = require('path');
const fs = require('fs');
const async = require("async");
const logger = require('../utilities/logger');
const request = require('request')

exports.checkAuthorization = function (req, res, next) {
    try {
        var apikey = req.headers['apikey'];
        if (process.env.APIKEY == apikey) {
            next();
        }
        else {
            if (process.env.ADMIN_APIKEY == apikey) {
                next();
            }
            else {
                res.status(401).send({
                    "code": 401,
                    "message": "UnAutorizedddsss User."
                });
            }
        }
    } catch (error) {
        console.log(error);
    }
}

exports.uploadAttachment = function (req, res) {

    fs.rename(req.files.Image.path, 'uploads/Attachments/' + req.files.Image.name,
        (error, result) => {
            if (error)
                res.send(error);
            else
                res.send({
                    "code": 200,
                    "message": "uploaded",
                });
        });
}

exports.checkToken = function (req, res, next) {

    try {
        if (req.headers['token']) {
            jwt.verify(req.headers['token'], process.env.SECRET, (error, data) => {
                if (error) {
                    res.status(403).send({
                        "code": 403,
                        "message": "Wrong Token."
                    });
                }
                else {
                    if (req.headers['apikey'] == process.env.APIKEY) {
                        if (req.body.CUSTOMER_ID && (req.body.CUSTOMER_ID).length == 1 && req.body.CUSTOMER_ID.toString() && data.data.CUSTOMER_ID == req.body.CUSTOMER_ID.toString()) {
                            next();
                        }
                        else {
                            if (req.body.CUSTOMER_ID && (req.body.CUSTOMER_ID).length == 1) {
                                res.status(403).send({
                                    "code": 403,
                                    "message": "Wrong Token."
                                });
                            }
                            else {
                                next();
                            }
                        }
                    }
                    else {
                        next();
                    }
                }
            });
        }
        else {
            res.send({
                "code": 403,
                "message": "No Token Provided."
            });
        }
    } catch (error) {
        console.log(error);
    }
}