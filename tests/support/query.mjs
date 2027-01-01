import {database} from "../../lib/db.mjs"
const d=await database()
console.log(JSON.stringify((await d.query(process.argv[2])).rows))
d.release()
