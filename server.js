const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const app = express();
app.use((req, res, next) => {res.set('Access-Control-Allow-Origin', '*'); next(); });
const uploadFolder = path.join(__dirname, 'uploads');

if (!fs.existsSync(uploadFolder)) {
    fs.mkdirSync(uploadFolder);
}

app.use('/uploads', express.static(uploadFolder));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadFolder);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});

app.use(express.json());

app.get('/', (req, res) => {
    res.send('Plant Health Monitor Backend is Running!');
});

const PORT = 3000;
app.post('/api/upload-leaf', upload.single('leaf'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({
            message: 'Please upload a leaf image'
        });
    }

    res.json({
        message: 'Leaf image uploaded successfully!',
        image: req.file.filename,
        imageUrl: `/uploads/${req.file.filename}`
    });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
}); 