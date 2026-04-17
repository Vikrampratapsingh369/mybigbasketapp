import express, { Request, Response } from "express";
import { ProductTable } from "../database/schemas/Product";
import { ProductView } from "../database/models/ProductView";

const apiRouter: express.Router = express.Router();

/**
 CREATE PRODUCT
 @url: POST http://127.0.0.1:5000/api/v1/products/
 */
apiRouter.post('/', async (request: Request, response: Response) => {
    try {
        const { name, image, price, qty, info } = request.body;

        // Check if product already exists
        const existingProduct = await ProductTable.findOne({ name });
        if (existingProduct) {
            return response.status(400).json({
                errors: [{ msg: "Product already exists." }]
            });
        }

        // Create new product
        const newProduct = new ProductTable({ name, image, price, qty, info });
        const savedProduct = await newProduct.save();

        return response.status(201).json({
            msg: "Product successfully created!",
            product: savedProduct
        });
    } catch (error: any) {
        return response.status(500).json({
            errors: [{ msg: error.message }]
        });
    }
});
/*
    @usage : Get all Products
    @url : http://127.0.0.1:5000/api/v1/products/
    @method : GET
    @fields : no-fields
    @access : PUBLIC
 */
apiRouter.get('/', async (request:express.Request , response:express.Response) => {
    try {
        let products = await ProductTable.find(); // select * from Products;
        response.status(200).json({
            products : products
        });
    }
    catch (error){
        return response.status(500).json({msg : 'Server Error!'});
    }
});


/**
 GET SINGLE PRODUCT
 @url: GET http://127.0.0.1:5000/api/v1/products/:productId
 @url : http://127.0.0.1:5000/api/v1/products/:productId
 @method : GET
 @fields : no-fields
 @access : PUBLIC
 */
apiRouter.get('/:productId', async (request: express.Request, response: express.Response) => {
    const { productId } = request.params;

    try {
        const product = await ProductTable.findById(productId);

        // 1. Check if product exists
        if (!product) {
            return response.status(404).json({
                msg: 'Product not found!'
            });
        }

        // 2. Return the product
        return response.status(200).json({ product });

    } catch (error: any) {
        // 3. Handle malformed MongoDB IDs (e.g., "123" instead of a valid hex string)
        if (error.kind === 'ObjectId') {
            return response.status(400).json({
                msg: 'Invalid Product ID format!'
            });
        }

        // 4. Handle actual database/connection errors
        return response.status(500).json({
            msg: 'Server Error'
        });
    }
});

/*
    @usage : Update a Product
    @url : http://127.0.0.1:5000/api/v1/products/:productId
    @method : PUT
    @fields : name , image , price , qty , info
    @access : PUBLIC
 */
apiRouter.put('/:productId', async (request: express.Request, response: express.Response) => {
    const { productId } = request.params;

    try {
        const { name, image, price, qty, info } = request.body;

        // Find and update in one go
        // { new: true } returns the updated document instead of the old one
        // { runValidators: true } ensures the update follows your Schema rules
        const updatedProduct = await ProductTable.findByIdAndUpdate(
            productId,
            { $set: { name, image, price, qty, info } },
            { new: true, runValidators: true }
        );

        if (!updatedProduct) {
            return response.status(404).json({ msg: 'Product not found!' });
        }

        return response.status(200).json({
            msg: 'Product updated successfully',
            product: updatedProduct
        });

    } catch (error: any) {
        if (error.kind === 'ObjectId') {
            return response.status(400).json({ msg: 'Invalid Product ID format!' });
        }
        return response.status(500).json({ msg: 'Server Error' });
    }
});

/**
 DELETE A PRODUCT
 @url: DELETE http://127.0.0.1:5000/api/v1/products/:productId
 */
apiRouter.delete('/:productId', async (request: Request, response: Response) => {
    const { productId } = request.params;

    try {
        // 1. Attempt to find and delete in one operation
        const product = await ProductTable.findByIdAndDelete(productId);

        // 2. If product is null, it didn't exist in the DB
        if (!product) {
            return response.status(404).json({
                errors: [{ msg: "Product not found" }]
            });
        }

        // 3. Success response
        return response.status(200).json({
            msg: 'Product has been deleted successfully.'
        });

    } catch (error: any) {
        // 4. Handle invalid MongoDB ObjectIds
        if (error.kind === 'ObjectId') {
            return response.status(400).json({
                errors: [{ msg: 'Invalid Product ID format.' }]
            });
        }

        // 5. Handle actual Server Errors
        return response.status(500).json({
            errors: [{ msg: 'Server Error' }]
        });
    }
});

export default apiRouter;