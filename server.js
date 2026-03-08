

    const express = require('express');
    const app = express();
    const fs = require('fs');
    exports.jwt = require('jsonwebtoken');
    const helmet = require('helmet');
    exports.dotenv = require('dotenv').config();
    exports.applicationkey = process.env.APPLICATION_KEY;
    const port = process.env.PORT;
    const hostname = process.env.HOST_NAME;
    const dbname = process.env.MYSQL_DATABASE;
    const path = require('path');
    const cors = require('cors');
    const bodyParser = require('body-parser');
    app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
    app.use(bodyParser.json({ limit: '50mb', extended: true }));
	app.set('trust proxy', true);
    //app.use(cors());
app.use(cors());

    const https = require('https');


    const options = {
        key: fs.readFileSync('/etc/letsencrypt/live/wcm.shipdartexpress.com/privkey.pem'),
        cert: fs.readFileSync('/etc/letsencrypt/live/wcm.shipdartexpress.com/fullchain.pem'),
    };

    // Routes and Middleware
    const globalRoutes = require('./routes/global');
    app.use('/static', express.static(path.join(__dirname, './uploads')));

    app.use('/', function timeLog(req, res, next) {
        const supportKey = req.headers['supportkey'];
        console.log("Requested time:", new Date().toLocaleString(), "Requested Method:", req.method, req.url, "IP:", req.connection.remoteAddress, "SupportKey:", supportKey);
        const oldSend = res.send;
        res.send = function (data) {
            const logData = {
                method: req.method,
                route: req.url,
                date_time: require('./utilities/globalModule').getSystemDate(),
                request_headers: req.headers,
                request_body: req.body,
                response: data
            };
            const startdate = new Date();
            const filename = `${startdate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/\s+/g, '_')}`;
            oldSend.apply(res, arguments);
        };
        next();
    });

    app.use('/', globalRoutes);
    app.use(helmet());
    app.disable('x-powered-by');

   app.listen(port, hostname, () => {
    console.log(`🚀 App running on http://${hostname}:${port}`);
});
