import { configureStore } from "@reduxjs/toolkit";
import logger from "redux-logger";

import {rootReducer} from "./rootReducer"

export const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) =>
        getDefaultMiddleware().concat(logger),
    devTools: true
});


// Types for TypeScript
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;