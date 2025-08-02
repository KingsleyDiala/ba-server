import asyncHandler from "express-async-handler";
import { checkRecordExists, getRecord } from "../services/db/index.js";
import pool from "../config/db.js";
// @desc        Get app theme
// route        GET api/appTheme
// @access      Private
const getAppTheme = asyncHandler(async (req, res) => {
    const { user_id } = req.body;
    const record = await getRecord({
        argument: user_id,
        table_name: "dashboard_theme",
        column_name: "user_id",
    });
    res.status(200).json(record);
});
// @desc        UPDATE App theme
// route        PUT api/appTheme
// @access      private
const updateAppTheme = asyncHandler(async (req, res) => {
    const { user_id, layout_type, layout_color, layout_width, menu_position, sidebar_type, sidebar_theme, topbar_theme, } = req.body;
    const recordExist = await checkRecordExists({
        argument: user_id,
        tableName: "dashboard_theme",
        columnName: "user_id",
    });
    if (!recordExist) {
        res.status(400);
        throw new Error(`Record not found! Cannot update record with user id ${user_id}.`);
    }
    else {
        const updateRecord = await pool.query(`UPDATE dashboard_theme SET layout_type = $2, layout_color = $3, layout_width=$4, menu_position = $5, sidebar_type = $6, sidebar_theme = $7, topbar_theme = $8 WHERE user_id = $1 RETURNING *`, [
            user_id,
            layout_type,
            layout_color,
            layout_width,
            menu_position,
            sidebar_type,
            sidebar_theme,
            topbar_theme,
        ]);
        if (!updateRecord) {
            res.status(402);
            throw new Error("Something went wrong while updating record. Try again.");
        }
        res.status(200).json(updateRecord.rows);
    }
});
export { updateAppTheme, getAppTheme };
//# sourceMappingURL=appThemeController.js.map