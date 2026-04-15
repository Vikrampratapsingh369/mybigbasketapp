import mongoose, { Schema, Model } from "mongoose";
import { ProductView } from "../models/ProductView";

// Define schema with proper typing
const productSchema: Schema<ProductView> = new Schema(
    {
        name: { type: String, required: true },
        image: { type: String, required: true },
        price: { type: Number, required: true },
        qty: { type: Number, required: true },
        info: { type: String, required: true },
    },
    { timestamps: true }
);

// ✅ Use PascalCase model name
export const ProductTable: Model<ProductView> =
    mongoose.model<ProductView>("Product", productSchema);