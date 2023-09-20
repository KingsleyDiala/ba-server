import asyncHandler from "express-async-handler";
// @desc        Get students
// route        POST api/students/profile
// @access      Private
const getStudents = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Get Students" });
});
// @desc        Register students/set token
// route        POST api/students
// @access      Public
const registerStudent = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Register Student" });
});
// @desc        Logout students/destroy token
// route        POST api/students/Logout
// @access      private
const logoutStudent = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Logout Student" });
});
// @desc        UPDATE students profile
// route        PUT api/students/profile
// @access      private
const updateStudent = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Update Student" });
});
// @desc        Delete students/destroy token
// route        DELETE api/students/profile
// @access      Public
const deleteStudent = asyncHandler(async (req, res) => {
    res.status(200).json({ message: "Delete Student" });
});
export { registerStudent, logoutStudent, updateStudent, deleteStudent, getStudents };
//# sourceMappingURL=studentsController.js.map