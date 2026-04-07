"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const path_1 = __importDefault(require("path"));
const app = (0, express_1.default)();
const PORT = process.env.PORT || 3000;
app.use(express_1.default.static(path_1.default.join(__dirname, '..', 'public')));
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', game: 'EpicFury Desert Storm' });
});
app.listen(PORT, () => {
    console.log(`EpicFury server running on port ${PORT}`);
});
