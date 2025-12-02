/**
 * AStarPathfinder
 * كلاس مخصص لتنفيذ خوارزمية A* على شبكة (Grid).
 */
class AStarPathfinder {
    constructor(gridData, width, height) {
        this.gridData = gridData; // إشارة إلى بيانات الشبكة في ملف اللعبة
        this.width = width;
        this.height = height;
        this.gridNodes = []; // سنقوم بتحويل بيانات الشبكة إلى Nodes
    }

    // دالة Heuristic (Manhattan Distance)
    // تحسب المسافة التقديرية للهدف بدون اعتبار العوائق
    heuristic(pos0, pos1) {
        let d1 = Math.abs(pos1.x - pos0.x);
        let d2 = Math.abs(pos1.y - pos0.y);
        return d1 + d2;
    }

    // الوظيفة الرئيسية لإيجاد المسار
    findPath(startPos, endPos) {
        this.resetNodes(); // إعادة تهيئة العقد قبل كل عملية بحث

        let startNode = this.gridNodes[startPos.x][startPos.y];
        let endNode = this.gridNodes[endPos.x][endPos.y];

        let openSet = []; // العقد التي سيتم تقييمها (المربعات الخضراء)
        let closedSet = []; // العقد التي تم تقييمها (المربعات الحمراء)

        openSet.push(startNode);

        while (openSet.length > 0) {
            // 1. البحث عن العقدة ذات أقل قيمة F في الـ OpenSet
            let winner = 0;
            for (let i = 0; i < openSet.length; i++) {
                if (openSet[i].f < openSet[winner].f) {
                    winner = i;
                }
            }
            let current = openSet[winner];

            // 2. هل وصلنا للهدف؟
            if (current === endNode) {
                // تم إيجاد المسار! نقوم بتتبع المسار للخلف
                let path = [];
                let temp = current;
                path.push(temp);
                while (temp.parent) {
                    path.push(temp.parent);
                    temp = temp.parent;
                }
                // نرجع النتائج بما فيها المجموعات لغايات العرض (Visualization)
                return {
                    path: path.reverse(), // عكس المسار ليبدأ من البداية
                    openSet: openSet,
                    closedSet: closedSet
                };
            }

            // 3. نقل العقدة الحالية من Open إلى Closed
            this.removeFromArray(openSet, current);
            closedSet.push(current);

            // 4. فحص الجيران
            let neighbors = current.neighbors;
            for (let i = 0; i < neighbors.length; i++) {
                let neighbor = neighbors[i];

                // إذا كان الجار في ClosedSet أو كان حاجزاً، نتجاهله
                if (closedSet.includes(neighbor) || neighbor.isWall) {
                    continue;
                }

                // حساب تكلفة G الجديدة (تكلفة الوصول للجدار الحالي + تكلفة الجار نفسه)
                // هنا يظهر تأثير "الطين" (neighbor.cost)
                let tempG = current.g + neighbor.cost;

                let newPath = false;
                if (openSet.includes(neighbor)) {
                    // إذا كان الجار موجوداً مسبقاً في OpenSet، نتحقق مما إذا كان المسار الجديد أقصر
                    if (tempG < neighbor.g) {
                        neighbor.g = tempG;
                        newPath = true;
                    }
                } else {
                    // إذا لم يكن موجوداً، نضيفه ونحسب تكلفته
                    neighbor.g = tempG;
                    newPath = true;
                    openSet.push(neighbor);
                }

                // إذا وجدنا مساراً أفضل لهذا الجار، نحدث بياناته
                if (newPath) {
                    neighbor.h = this.heuristic(neighbor, endNode);
                    neighbor.f = neighbor.g + neighbor.h; // المعادلة الأساسية: F = G + H
                    neighbor.parent = current; // لحفظ مسار العودة
                }
            }
        }

        // لم يتم العثور على مسار (محاصر)
        return { path: [], openSet: openSet, closedSet: closedSet };
    }

    // دوال مساعدة داخلية
    removeFromArray(arr, elt) {
        for (let i = arr.length - 1; i >= 0; i--) {
            if (arr[i] === elt) {
                arr.splice(i, 1);
            }
        }
    }

    resetNodes() {
        // تحويل بيانات الشبكة البسيطة إلى كائنات Node تحتوي على F, G, H
        this.gridNodes = new Array(this.width);
        for (let i = 0; i < this.width; i++) {
            this.gridNodes[i] = new Array(this.height);
            for (let j = 0; j < this.height; j++) {
                this.gridNodes[i][j] = new Node(i, j, this.gridData[i][j].isWall, this.gridData[i][j].cost);
            }
        }
        // إضافة الجيران لكل عقدة
        for (let i = 0; i < this.width; i++) {
            for (let j = 0; j < this.height; j++) {
                this.gridNodes[i][j].addNeighbors(this.gridNodes, this.width, this.height);
            }
        }
    }
}

// كلاس يمثل مربعاً واحداً في الشبكة لغايات الخوارزمية
class Node {
    constructor(x, y, isWall, cost) {
        this.x = x; // الإحداثيات في المصفوفة
        this.y = y;
        this.f = 0; // التكلفة الكلية
        this.g = 0; // التكلفة من البداية
        this.h = 0; // التكلفة التقديرية للنهاية
        this.neighbors = [];
        this.parent = undefined;
        this.isWall = isWall;
        this.cost = cost; // تكلفة العبور (1 عادي، 5 طين)
    }

    addNeighbors(grid, cols, rows) {
        let i = this.x;
        let j = this.y;
        // الحركة في 4 اتجاهات (فوق، تحت، يمين، يسار)
        if (i < cols - 1) this.neighbors.push(grid[i + 1][j]);
        if (i > 0) this.neighbors.push(grid[i - 1][j]);
        if (j < rows - 1) this.neighbors.push(grid[i][j + 1]);
        if (j > 0) this.neighbors.push(grid[i][j - 1]);
    }
}